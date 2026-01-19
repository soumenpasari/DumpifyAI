"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import { useSession } from "next-auth/react"
import { Button } from "@/components/ui/button"
import {
    Form,
    FormControl,
    FormField,
    FormItem,
    FormLabel,
    FormMessage,
    FormDescription,
} from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import toast from "react-hot-toast"

const formSchema = z.object({
    targetFolder: z.string().min(1, "Folder path is required"),
})

export default function WelcomePage() {
    const router = useRouter()
    const { data: session, update: updateSession } = useSession()
    const [isLoading, setIsLoading] = useState(false)

    const form = useForm<z.infer<typeof formSchema>>({
        resolver: zodResolver(formSchema),
        defaultValues: {
            targetFolder: "",
        },
    })

    async function onSubmit(values: z.infer<typeof formSchema>) {
        if (!session?.user?.username) {
            toast.error("User not authenticated")
            return
        }

        setIsLoading(true)
        try {
            const res = await fetch("http://localhost:5000/api/user/target-folder", {
                method: "PATCH",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    username: session.user.username,
                    targetFolder: values.targetFolder,
                }),
            })

            const data = await res.json()

            if (!res.ok) {
                throw new Error(data.message || "Failed to update folder")
            }

            // Update NextAuth session with new folder
            await updateSession({
                ...session,
                user: {
                    ...session.user,
                    targetBackupFolder: values.targetFolder
                }
            })

            toast.success("Setup complete!")
            router.refresh()
            router.push("/") // Redirect to Home/Dashboard
        } catch (error: any) {
            toast.error(error.message)
        } finally {
            setIsLoading(false)
        }
    }

    return (
        <div className="flex min-h-screen items-center justify-center bg-background p-4">
            <Card className="w-full max-w-md border-border bg-card">
                <CardHeader className="space-y-1">
                    <CardTitle className="text-2xl font-bold tracking-tight text-primary">Welcome to Dumpify</CardTitle>
                    <CardDescription>
                        Where should we store your media backups?
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <Form {...form}>
                        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                            <FormField
                                control={form.control}
                                name="targetFolder"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Backup Folder Path (Server-side)</FormLabel>
                                        <FormControl>
                                            <Input placeholder="/path/to/backup/folder" {...field} />
                                        </FormControl>
                                        <FormDescription>
                                            Enter an absolute path on the machine where Dumpify Server is running.
                                        </FormDescription>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <Button className="w-full" type="submit" disabled={isLoading}>
                                {isLoading ? "Validating..." : "Complete Setup"}
                            </Button>
                        </form>
                    </Form>
                </CardContent>
            </Card>
        </div>
    )
}
