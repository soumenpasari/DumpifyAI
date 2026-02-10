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

    // Reset to root when opening
    useEffect(() => {
        if (open && session?.user?.username) {
            // If we have a previous path, maybe keep it? Or reset?
            // Let's keep it if valid, but if empty, go to ROOT.
            fetchPath(currentPath)
        }
    }, [open, session]) // Removed currentPath from dep array to avoid loops, explicit calls only

    const fetchPath = async (path: string) => {
        if (!session?.user?.username) return
        setLoading(true)
        setError("")
        try {
            // If path is empty, we want Root
            const queryPath = path || "ROOT";
            const res = await fetch(`http://localhost:5000/api/blueprints/browse?username=${session.user.username}&path=${encodeURIComponent(queryPath)}`)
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
        let newPath = "";

        if (currentPath === "") {
            // We are at Root. Clicked on "C:\" (Drive) or "MTP://..." (Device)
            // Backend returns drives with trailing slash usually "C:\"
            // If MTP, it returns "MTP://Name"
            newPath = folderName;
        } else {
            // We are inside a folder
            const separator = currentPath.endsWith('/') || currentPath.endsWith('\\') ? '' : '/';
            // Normalize separator for MTP vs Windows
            newPath = `${currentPath}${separator}${folderName}`;
        }

        fetchPath(newPath)
    }

    const handleUp = () => {
        if (currentPath === "" || currentPath === "ROOT") return; // Key already at root

        // If we are at a drive root "C:\", up should go to "" (ROOT)
        // If we are at "MTP://Device", up should go to "" (ROOT)

        // Simple heuristic: If parentPath is returned by API, use it?
        // But API parentPath might be null for Root.

        // Let's try to deduce manually or fetch parent from API state if we stored it (we didn't store parentPath in state, only folders).
        // Let's implement a simple "Up" logic:

        if (currentPath.endsWith(':\\') || currentPath.startsWith('MTP://') && currentPath.split('/').length === 3) {
            // "C:\" or "MTP://DeviceName" -> Go Root
            setCurrentPath("");
            fetchPath("");
            return;
        }

        // Otherwise use ".." logic which backend handles, OR string manipulation
        // Backend `path.resolve(..., '..')` works for FS.
        // For MTP, we need string manipulation.
        // Let's just ask backend for `..` relative to current, relying on backend to resolve it.
        // BUT `MTP://Device/Folder/..` needs backend support.
        // Backend browse logic for MTP currently handles explicit paths.
        // It DOES calculate `parentPath` in the response! 
        // Let's use the `parentPath` from the previous response appropriately.
        // Ah, I didn't store parentPath in state. I should.

        // Quick fix: simple string manipulation
        let newPath = "";
        if (currentPath.includes('/')) {
            newPath = currentPath.substring(0, currentPath.lastIndexOf('/'));
        } else if (currentPath.includes('\\')) {
            newPath = currentPath.substring(0, currentPath.lastIndexOf('\\'));
        }

        // If we stripped everything, go root
        if (newPath.endsWith(':')) newPath += '\\'; // C: -> C:\

        fetchPath(newPath);
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-md">
                <DialogHeader>
                    <DialogTitle>{title}</DialogTitle>
                </DialogHeader>

                <div className="flex items-center gap-2 p-2 bg-muted rounded text-sm font-mono truncate">
                    <FolderOpen className="h-4 w-4 shrink-0" />
                    <span className="truncate direction-rtl" dir="rtl">{currentPath || "My Computer"}</span>
                </div>

                <div className="h-[300px] border rounded-md overflow-hidden flex flex-col">
                    {loading ? (
                        <div className="flex-1 flex items-center justify-center">
                            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                        </div>
                    ) : error ? (
                        <div className="flex-1 flex items-center justify-center text-destructive p-4 text-center">
                            Error: {error}
                            <Button variant="link" onClick={() => fetchPath("")}>Go Home</Button>
                        </div>
                    ) : (
                        <div className="flex-1 overflow-y-auto p-2 space-y-1">
                            {/* Up Button */}
                            {currentPath && (
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    className="w-full justify-start font-normal text-muted-foreground hover:text-foreground"
                                    onClick={handleUp}
                                >
                                    <ArrowUp className="mr-2 h-4 w-4" /> .. (Up)
                                </Button>
                            )}

                            {folders.map(folder => (
                                <Button
                                    key={folder}
                                    variant="ghost"
                                    size="sm"
                                    className="w-full justify-start font-normal"
                                    onClick={() => handleFolderClick(folder)}
                                >
                                    <Folder className={`mr-2 h-4 w-4 ${folder.startsWith('MTP://') ? 'text-purple-500 fill-purple-500/20' : 'text-blue-500 fill-blue-500/20'}`} />
                                    {folder.replace('MTP://', '')}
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
                    }} disabled={!currentPath}>
                        <Check className="mr-2 h-4 w-4" /> Select This Folder
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
