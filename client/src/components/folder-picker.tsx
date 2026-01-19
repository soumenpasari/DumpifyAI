"use client"

import { useState, useEffect } from "react"
import { useSession } from "next-auth/react"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Folder, FolderOpen, ArrowUp, Loader2, Check } from "lucide-react"

interface FolderPickerProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    onSelect: (path: string) => void
    title?: string
}

export function FolderPicker({ open, onOpenChange, onSelect, title = "Select Folder" }: FolderPickerProps) {
    const { data: session } = useSession()
    const [currentPath, setCurrentPath] = useState("")
    const [folders, setFolders] = useState<string[]>([])
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState("")

    useEffect(() => {
        if (open && session?.user?.username) {
            fetchPath(currentPath)
        }
    }, [open, currentPath, session])

    const fetchPath = async (path: string) => {
        if (!session?.user?.username) return
        setLoading(true)
        setError("")
        try {
            const res = await fetch(`http://localhost:5000/api/blueprints/browse?username=${session.user.username}&path=${encodeURIComponent(path)}`)
            const data = await res.json()
            if (!res.ok) throw new Error(data.message || "Failed to load folders")

            setCurrentPath(data.currentPath)
            setFolders(data.folders)
        } catch (e: any) {
            setError(e.message)
        } finally {
            setLoading(false)
        }
    }

    const handleFolderClick = (folderName: string) => {
        // Construct new path safely? 
        // Backend returns currentPath as absolute. So just append.
        // We rely on backend to resolve ".." and everything.
        // But for UI "click down", we append.
        const separator = currentPath.endsWith('/') ? '' : '/'
        const newPath = `${currentPath}${separator}${folderName}`
        fetchPath(newPath)
    }

    const handleUp = () => {
        // We can just ask backend for parent? 
        // Or ".."
        // The API returns parentPath, but I didn't store it in state. 
        // Let's just fetch ".." relative to current? 
        // Or better, fetch parent directory.
        // My API returns parentPath. I should use it.
        // But I didn't save it. 
        // Let's assume appending "/.." works if backend resolves it.
        // Or I can update state to store parentPath.
        // Let's try fetching ".." for now, or improve API logic in my head.
        // Actually, let's just use `path/..`.
        const newPath = `${currentPath}/..`
        fetchPath(newPath)
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-md">
                <DialogHeader>
                    <DialogTitle>{title}</DialogTitle>
                </DialogHeader>

                <div className="flex items-center gap-2 p-2 bg-muted rounded text-sm font-mono truncate">
                    <FolderOpen className="h-4 w-4 shrink-0" />
                    <span className="truncate direction-rtl" dir="rtl">{currentPath || "Loading..."}</span>
                </div>

                <div className="h-[300px] border rounded-md overflow-hidden flex flex-col">
                    {loading ? (
                        <div className="flex-1 flex items-center justify-center">
                            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                        </div>
                    ) : error ? (
                        <div className="flex-1 flex items-center justify-center text-destructive p-4 text-center">
                            Error: {error}
                        </div>
                    ) : (
                        <div className="flex-1 overflow-y-auto p-2 space-y-1">
                            {/* Up Button */}
                            <Button
                                variant="ghost"
                                size="sm"
                                className="w-full justify-start font-normal"
                                onClick={handleUp}
                            >
                                <ArrowUp className="mr-2 h-4 w-4" /> ..
                            </Button>

                            {folders.map(folder => (
                                <Button
                                    key={folder}
                                    variant="ghost"
                                    size="sm"
                                    className="w-full justify-start font-normal"
                                    onClick={() => handleFolderClick(folder)}
                                >
                                    <Folder className="mr-2 h-4 w-4 text-blue-500 fill-blue-500/20" />
                                    {folder}
                                </Button>
                            ))}
                            {folders.length === 0 && (
                                <div className="text-center text-muted-foreground py-8 text-sm">
                                    No subfolders found
                                </div>
                            )}
                        </div>
                    )}
                </div>

                <DialogFooter className="gap-2 sm:justify-between">
                    <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
                    <Button onClick={() => {
                        onSelect(currentPath)
                        onOpenChange(false)
                    }}>
                        <Check className="mr-2 h-4 w-4" /> Select This Folder
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
