"use client"

import { useState } from "react"
import { useSession } from "next-auth/react"
import { useTheme } from "next-themes"
import { Moon, Sun, Eraser, FolderSync } from "lucide-react"
import toast from "react-hot-toast"
import { Button } from "@/components/ui/button"
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog"
import { FolderPicker } from "@/components/folder-picker"

export default function SettingsPage() {
    const { data: session } = useSession()
    const { setTheme, theme } = useTheme()
    const { update: updateSession } = useSession() // Get update function based on docs

    const [isEditingFolder, setIsEditingFolder] = useState(false)
    const [newFolder, setNewFolder] = useState("")
    const [isSaving, setIsSaving] = useState(false)
    const [isCleanupDialogOpen, setIsCleanupDialogOpen] = useState(false)

    const handleSaveParams = async () => {
        if (!session?.user?.username) return;
        setIsSaving(true)
        try {
            // Reusing the endpoint from welcome page or similar
            const res = await fetch("http://localhost:5000/api/user/target-folder", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    username: session.user.username,
                    targetFolder: newFolder
                })
            })

            if (!res.ok) throw new Error("Failed to update folder")

            // Update session
            await updateSession({
                ...session,
                user: { ...session.user, targetBackupFolder: newFolder }
            })

            toast.success("Folder updated")
            setIsEditingFolder(false)
        } catch (e) {
            toast.error("Error updating folder")
        } finally {
            setIsSaving(false)
        }
    }

    // Password Update State
    const [newPassword, setNewPassword] = useState("")
    const [confirmPassword, setConfirmPassword] = useState("")
    const [isUpdatingPassword, setIsUpdatingPassword] = useState(false)

    const handleUpdatePassword = async () => {
        if (!newPassword || !confirmPassword) {
            toast.error("Please fill in all fields")
            return
        }
        if (newPassword !== confirmPassword) {
            toast.error("New passwords do not match")
            return
        }
        if (newPassword.length < 6) {
            toast.error("Password must be at least 6 characters")
            return
        }

        setIsUpdatingPassword(true)
        try {
            const res = await fetch("http://localhost:5000/api/auth/password", {
                method: "PUT",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${session?.user?.accessToken || ''}`
                },
                body: JSON.stringify({
                    username: session?.user?.username,
                    newPassword
                })
            })

            const data = await res.json()
            if (!res.ok) throw new Error(data.message || "Failed to update password")

            toast.success("Password updated successfully")
            setNewPassword("")
            setConfirmPassword("")
        } catch (e: any) {
            toast.error(e.message)
        } finally {
            setIsUpdatingPassword(false)
        }
    }

    // Cleanup State
    const [isCleaning, setIsCleaning] = useState(false)

    const executeCleanup = async () => {
        if (!session?.user?.username) return;

        setIsCleaning(true);
        try {
            const res = await fetch(`/api/media/cleanup?username=${session.user.username}`, {
                method: 'POST'
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.message || 'Cleanup failed');

            toast.success(data.message);
            setIsCleanupDialogOpen(false);
        } catch (e: any) {
            toast.error(e.message || "Failed to cleanup gallery");
        } finally {
            setIsCleaning(false);
        }
    }

    const startCleanup = () => setIsCleanupDialogOpen(true);

    // Folder Picker State
    const [pickerOpen, setPickerOpen] = useState(false)

    const handlePickerSelect = (path: string) => {
        if (!path) return
        setNewFolder(path)
        setPickerOpen(false)
    }

    return (
        <div className="space-y-6">
            <h1 className="text-3xl font-bold tracking-tight">Settings</h1>

            {/* Appearance */}
            <Card>
                <CardHeader>
                    <CardTitle>Appearance</CardTitle>
                    <CardDescription>
                        Customize the interface theme.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="flex items-center space-x-2">
                        <Button
                            variant={theme === "light" ? "default" : "outline"}
                            size="sm"
                            onClick={() => setTheme("light")}
                            className="gap-2"
                        >
                            <Sun className="h-4 w-4" /> Light
                        </Button>
                        <Button
                            variant={theme === "dark" ? "default" : "outline"}
                            size="sm"
                            onClick={() => setTheme("dark")}
                            className="gap-2"
                        >
                            <Moon className="h-4 w-4" /> Dark
                        </Button>
                        <Button
                            variant={theme === "system" ? "default" : "outline"}
                            size="sm"
                            onClick={() => setTheme("system")}
                        >
                            System
                        </Button>
                    </div>
                </CardContent>
            </Card>

            {/* Account Info */}
            <Card>
                <CardHeader>
                    <CardTitle>Account Information</CardTitle>
                    <CardDescription>
                        Your account details and backup configuration.
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="grid gap-2">
                        <Label>Username</Label>
                        <Input value={session?.user?.username || ''} disabled />
                    </div>
                    <div className="grid gap-2">
                        <div className="flex items-center justify-between">
                            <Label>Target Backup Folder</Label>
                            {isEditingFolder ? (
                                <div className="flex gap-2">
                                    <Button size="sm" variant="ghost" onClick={() => setIsEditingFolder(false)}>Cancel</Button>
                                    <Button size="sm" onClick={handleSaveParams} disabled={isSaving}>Save</Button>
                                </div>
                            ) : (
                                <Button size="sm" variant="outline" className="h-6 text-xs" onClick={() => {
                                    setNewFolder(session?.user?.targetBackupFolder || '')
                                    setIsEditingFolder(true)
                                }}>Edit</Button>
                            )}
                        </div>
                        <div className="flex gap-2">
                            <Input
                                value={isEditingFolder ? newFolder : (session?.user?.targetBackupFolder || '')}
                                disabled={!isEditingFolder}
                                onChange={(e) => setNewFolder(e.target.value)}
                            />
                            {isEditingFolder && (
                                <Button variant="outline" size="icon" onClick={() => setPickerOpen(true)} title="Browse Folder">
                                    <FolderSync className="h-4 w-4" />
                                </Button>
                            )}
                        </div>
                        {!isEditingFolder && (
                            <p className="text-xs text-muted-foreground">
                                All backups will be stored here in Year/Month structure.
                            </p>
                        )}
                    </div>
                </CardContent>
            </Card>




            {/* Security */}
            <Card>
                <CardHeader>
                    <CardTitle>Security</CardTitle>
                    <CardDescription>
                        Update your password to keep your account secure.
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="grid gap-2">
                        <Label>New Password</Label>
                        <Input
                            type="password"
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                        />
                    </div>
                    <div className="grid gap-2">
                        <Label>Confirm New Password</Label>
                        <Input
                            type="password"
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                        />
                    </div>
                    <div className="flex justify-end">
                        <Button onClick={handleUpdatePassword} disabled={isUpdatingPassword}>
                            {isUpdatingPassword ? "Updating..." : "Update Password"}
                        </Button>
                    </div>
                </CardContent>
            </Card>

            {/* Clean Up */}
            <Card>
                <CardHeader>
                    <CardTitle>Clean Up</CardTitle>
                    <CardDescription>
                        Manage your gallery index.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="flex flex-col gap-2">
                        <p className="text-sm text-muted-foreground">
                            Scan your library to detect files that have been deleted from the disk and hide them from the gallery.
                        </p>
                        <Button
                            variant="destructive"
                            onClick={startCleanup}
                            disabled={isCleaning}
                            className="w-fit mt-2 gap-2"
                        >
                            <Eraser className="h-4 w-4" />
                            {isCleaning ? "Cleaning..." : "Refresh Gallery"}
                        </Button>
                    </div>
                </CardContent>
            </Card>



            <Dialog open={isCleanupDialogOpen} onOpenChange={setIsCleanupDialogOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Refresh Gallery Index</DialogTitle>
                        <DialogDescription>
                            This will scan your entire library to detect changes.
                            <br /><br />
                            &bull; Files missing from disk will be hidden.<br />
                            &bull; Files found again on disk will be restored.
                            <br /><br />
                            Do you want to continue?
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsCleanupDialogOpen(false)}>Cancel</Button>
                        <Button variant="destructive" onClick={executeCleanup} disabled={isCleaning}>
                            {isCleaning ? "Processing..." : "Yes, Refresh"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <div className="text-sm text-muted-foreground pt-10">
                Dumpify v1.0.0
            </div>
            <FolderPicker
                open={pickerOpen}
                onOpenChange={setPickerOpen}
                onSelect={handlePickerSelect}
            />
        </div >
    )
}
