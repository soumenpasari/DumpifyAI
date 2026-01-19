"use client"

import { useState, useEffect } from "react"
import { useSession } from "next-auth/react"
import { Plus, Play, Trash2, FolderSync, CheckCircle2, Loader2, Square, Edit } from "lucide-react"
import { Progress } from "@/components/ui/progress"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog"

import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import { FolderPicker } from "@/components/folder-picker"
import toast from "react-hot-toast"
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"

// Types
interface Blueprint {
    _id: string;
    name: string;
    sourceFolder: string;
    targetFolder?: string;
    fileTypes: {
        images: string[];
        videos: string[];
        documents: string[];
    };
    createdAt: string;
    status?: 'idle' | 'running' | 'completed' | 'error';
    progress?: {
        processed: number;
        total: number;
        currentFile: string;
        stats: {
            images: number;
            videos: number;
            documents: number;
            totalSize: number;
        }
    };
    lastRunAt?: string;
    targetAlbumId?: string;
}

export default function BackupPage() {
    const { data: session } = useSession()
    const queryClient = useQueryClient()
    const [isCreateOpen, setIsCreateOpen] = useState(false)
    const [activeBackupIds, setActiveBackupIds] = useState<Set<string>>(new Set())

    // New Blueprint State
    const [newName, setNewName] = useState("")
    const [newSource, setNewSource] = useState("")
    const [newTarget, setNewTarget] = useState("")
    const [newAlbumId, setNewAlbumId] = useState<string>("none")
    const [selectedTypes, setSelectedTypes] = useState({
        images: true,
        videos: true,
        documents: false
    })

    // Edit State
    const [editingBlueprint, setEditingBlueprint] = useState<Blueprint | null>(null)
    const [editName, setEditName] = useState("")
    const [editSource, setEditSource] = useState("")
    const [editTarget, setEditTarget] = useState("")
    const [editAlbumId, setEditAlbumId] = useState<string>("none")
    const [editTypes, setEditTypes] = useState({
        images: true,
        videos: true,
        documents: false
    })

    // Folder Picker State
    const [pickerOpen, setPickerOpen] = useState(false)
    const [pickerMode, setPickerMode] = useState<'create-source' | 'create-target' | 'edit-source' | 'edit-target' | null>(null)

    const openPicker = (mode: 'create-source' | 'create-target' | 'edit-source' | 'edit-target') => {
        setPickerMode(mode)
        setPickerOpen(true)
    }

    const handlePickerSelect = (path: string) => {
        if (!path) return
        switch (pickerMode) {
            case 'create-source': setNewSource(path); break;
            case 'create-target': setNewTarget(path); break;
            case 'edit-source': setEditSource(path); break;
            case 'edit-target': setEditTarget(path); break;
        }
    }

    const openEdit = (bp: Blueprint) => {
        setEditingBlueprint(bp)
        setEditName(bp.name)
        setEditSource(bp.sourceFolder)
        setEditTarget(bp.targetFolder || session?.user?.targetBackupFolder || "")
        setEditAlbumId(bp.targetAlbumId || "none")
        setEditTypes({
            images: bp.fileTypes.images.length > 0,
            videos: bp.fileTypes.videos.length > 0,
            documents: bp.fileTypes.documents.length > 0
        })
    }

    const handleUpdate = () => {
        if (!editingBlueprint) return;
        updateMutation.mutate({
            id: editingBlueprint._id,
            data: {
                name: editName,
                sourceFolder: editSource,
                targetFolder: editTarget,
                targetAlbumId: editAlbumId === "none" ? null : editAlbumId,
                fileTypes: {
                    images: editTypes.images ? ['jpg', 'png', 'jpeg', 'webp', 'heic'] : [],
                    videos: editTypes.videos ? ['mp4', 'mov', 'avi', 'mkv'] : [],
                    documents: editTypes.documents ? ['pdf', 'doc', 'docx', 'txt'] : []
                }
            }
        }, {
            onSuccess: () => setEditingBlueprint(null)
        })
    }

    // Fetch Albums for Selector
    const { data: albums } = useQuery({
        queryKey: ['albums', session?.user?.username],
        queryFn: async () => {
            if (!session?.user?.username) return []
            const res = await fetch(`http://localhost:5000/api/albums?username=${session.user.username}`)
            if (!res.ok) return []
            return res.json()
        },
        enabled: !!session?.user?.username
    })

    // Fetch Blueprints
    const { data: blueprints, isLoading } = useQuery({
        queryKey: ['blueprints', session?.user?.username],
        queryFn: async () => {
            if (!session?.user?.username) return []
            const res = await fetch(`http://localhost:5000/api/blueprints?username=${session.user.username}`)
            if (!res.ok) throw new Error("Failed to fetch blueprints")
            return res.json() as Promise<Blueprint[]>
        },
        enabled: !!session?.user?.username,
        refetchInterval: 2000 // Poll every 2 seconds for progress updates
    })

    // Monitor backups for completion to trigger Auto-Scan
    useEffect(() => {
        if (!blueprints) return;

        blueprints.forEach(bp => {
            if (activeBackupIds.has(bp._id) && bp.status === 'completed') {
                // Remove from active set to prevent duplicate triggers
                setActiveBackupIds(prev => {
                    const next = new Set(prev);
                    next.delete(bp._id);
                    return next;
                });

                // Check if any files were processed (images/videos)
                const stats = bp.progress?.stats;
                const hasMedia = (stats?.images || 0) + (stats?.videos || 0) > 0;
                const totalFiles = (stats?.images || 0) + (stats?.videos || 0) + (stats?.documents || 0);

                if (hasMedia) {
                    toast.success("Backup finished. Starting AI scan...", {
                        duration: 4000
                    });
                    scanMutation.mutate();
                } else if (totalFiles > 0) {
                    toast.success("Backup complete!");
                }
            }
        });
    }, [blueprints, activeBackupIds]);

    // AI Scan Mutation
    const scanMutation = useMutation({
        mutationFn: async () => {
            const res = await fetch(`/api/media/faces/scan?username=${session?.user?.username}`, {
                method: 'POST'
            });
            if (!res.ok) throw new Error("Scan failed");
            return res.json();
        },
        onSuccess: (data) => {
            queryClient.invalidateQueries({ queryKey: ['face-groups'] });
        },
        onError: () => {
            toast.error("AI scan failed to start.");
        }
    })

    // Create Mutation
    const createMutation = useMutation({
        mutationFn: async (data: any) => {
            const res = await fetch("http://localhost:5000/api/blueprints", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(data)
            })
            if (!res.ok) {
                const err = await res.json()
                throw new Error(err.message || "Failed to create")
            }
            return res.json()
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['blueprints'] })
            setIsCreateOpen(false)
            toast.success("Blueprint created!")
            setNewName("")
            setNewSource("")
            setNewTarget("")
        },
        onError: (e: any) => toast.error(e.message)
    })

    // Execute Mutation
    const executeMutation = useMutation({
        mutationFn: async (id: string) => {
            const res = await fetch(`http://localhost:5000/api/blueprints/${id}/execute`, {
                method: "POST"
            })
            if (!res.ok) {
                const err = await res.json()
                throw new Error(err.message)
            }
            return res.json()
        },
        onSuccess: (data, id) => {
            // Optimistic Update: Mark as running immediately to prevent stale 'completed' state triggering effect
            queryClient.setQueryData(['blueprints', session?.user?.username], (old: Blueprint[] | undefined) => {
                if (!old) return [];
                return old.map(bp =>
                    bp._id === id
                        ? { ...bp, status: 'running', progress: { processed: 0, total: 1, currentFile: '', stats: { images: 0, videos: 0, documents: 0, totalSize: 0 } } }
                        : bp
                );
            });

            queryClient.invalidateQueries({ queryKey: ['blueprints'] });
            toast.success("Backup started!");
            // Track this backup to trigger scan when done
            setActiveBackupIds(prev => {
                const newSet = new Set(prev);
                newSet.add(id);
                return newSet;
            });
        },
        onError: (e: any) => toast.error(e.message)
    })

    // Delete Mutation
    const deleteMutation = useMutation({
        mutationFn: async (id: string) => {
            const res = await fetch(`http://localhost:5000/api/blueprints/${id}`, {
                method: "DELETE"
            })
            if (!res.ok) throw new Error("Failed to delete")
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['blueprints'] })
            toast.success("Blueprint deleted")
        }
    })

    // Edit Mutation
    const updateMutation = useMutation({
        mutationFn: async ({ id, data }: { id: string, data: any }) => {
            const res = await fetch(`http://localhost:5000/api/blueprints/${id}`, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(data)
            })
            if (!res.ok) throw new Error("Failed to update")
            return res.json()
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['blueprints'] })
            toast.success("Blueprint updated")
        },
        onError: (e: any) => toast.error(e.message)
    })

    // Cancel Mutation
    const cancelMutation = useMutation({
        mutationFn: async (id: string) => {
            const res = await fetch(`http://localhost:5000/api/blueprints/${id}/cancel`, {
                method: "POST"
            })
            if (!res.ok) throw new Error("Failed to stop backup")
        },
        onSuccess: () => toast.success("Stopping backup...")
    })


    const handleCreate = () => {
        if (!session?.user?.username) return;

        createMutation.mutate({
            username: session.user.username,
            name: newName,
            sourceFolder: newSource,
            targetFolder: newTarget || session.user.targetBackupFolder,
            targetAlbumId: newAlbumId === "none" ? null : newAlbumId,
            fileTypes: {
                images: selectedTypes.images ? ['jpg', 'png', 'jpeg', 'webp', 'heic'] : [],
                videos: selectedTypes.videos ? ['mp4', 'mov', 'avi', 'mkv'] : [],
                documents: selectedTypes.documents ? ['pdf', 'doc', 'docx', 'txt'] : []
            }
        })
    }

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight">Backups</h1>
                    <p className="text-muted-foreground">Manage your backup blueprints and sync status.</p>
                </div>
                <Button onClick={() => setIsCreateOpen(true)} className="gap-2">
                    <Plus className="h-4 w-4" /> Create Blueprint
                </Button>
            </div>

            {/* Grid */}
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {isLoading && <p>Loading blueprints...</p>}

                {blueprints?.map((bp) => (
                    <Card key={bp._id} className="relative overflow-hidden group flex flex-col h-full">
                        <CardHeader className="pb-4">
                            <CardTitle className="flex justify-between items-start">
                                <span>{bp.name}</span>
                                <FolderSync className="h-5 w-5 text-muted-foreground" />
                            </CardTitle>
                            <CardDescription className="truncate" title={bp.sourceFolder}>
                                {bp.sourceFolder}
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            <div className="flex gap-2 text-xs text-muted-foreground mb-4">
                                {bp.fileTypes.images.length > 0 && <span className="bg-secondary px-2 py-1 rounded">Images</span>}
                                {bp.fileTypes.videos.length > 0 && <span className="bg-secondary px-2 py-1 rounded">Videos</span>}
                                {bp.fileTypes.documents.length > 0 && <span className="bg-secondary px-2 py-1 rounded">Docs</span>}
                            </div>

                            {/* Linked Album Badge */}
                            {bp.targetAlbumId && (
                                <div className="flex items-center gap-2 mb-4 text-xs">
                                    <span className="text-muted-foreground">Linked Album:</span>
                                    <span className="font-medium flex items-center gap-1 bg-secondary/50 px-2 py-1 rounded-sm">
                                        <FolderSync className="h-3 w-3" />
                                        {albums?.find((a: any) => a._id === bp.targetAlbumId)?.name || "Unknown Album"}
                                    </span>
                                </div>
                            )}




                            {/* Progress / Stats Info */}
                            {(bp.status === 'running' || bp.progress?.stats) && (
                                <div className="space-y-2 mt-4 border-t pt-2">
                                    {bp.status === 'completed' && (bp.progress?.stats?.images || 0) + (bp.progress?.stats?.videos || 0) + (bp.progress?.stats?.documents || 0) > 0 && (
                                        <p className="text-[10px] text-muted-foreground font-semibold">Successfully Copied:</p>
                                    )}
                                    <div className="flex justify-between text-xs font-medium">
                                        {bp.status === 'running' ? (
                                            <span className="animate-pulse text-blue-500">Backing up...</span>
                                        ) : (
                                            <span className="text-muted-foreground">Last Status: {bp.status || 'Idle'}</span>
                                        )}
                                        <span>{Math.round(((bp.progress?.processed || 0) / (bp.progress?.total || 1)) * 100)}%</span>
                                    </div>
                                    <Progress value={((bp.progress?.processed || 0) / (bp.progress?.total || 1)) * 100} className="h-2" />

                                    {bp.progress?.stats && (
                                        <div className="grid grid-cols-2 gap-2 text-[10px] text-muted-foreground mt-1">
                                            <div>🖼️ Images: {bp.progress.stats.images}</div>
                                            <div>🎥 Videos: {bp.progress.stats.videos}</div>
                                            <div>📄 Docs: {bp.progress.stats.documents}</div>
                                            <div>💾 Size: {(bp.progress.stats.totalSize / (1024 * 1024)).toFixed(1)} MB</div>
                                        </div>
                                    )}
                                    <div className="text-[10px] text-muted-foreground truncate" title={bp.progress?.currentFile}>
                                        {bp.status === 'running' ? `Current: ${bp.progress?.currentFile}` : `Last File: ${bp.progress?.currentFile}`}
                                    </div>
                                </div>
                            )}
                            {bp.status === 'completed' && (
                                <div className="mt-2 text-sm">
                                    {(bp.progress?.stats?.images || 0) + (bp.progress?.stats?.videos || 0) + (bp.progress?.stats?.documents || 0) > 0 ? (
                                        <div className="text-green-500 flex items-center gap-1">
                                            <CheckCircle2 className="h-3 w-3" />
                                            <span className="font-semibold">Backup Complete</span>
                                        </div>
                                    ) : (
                                        <div className="text-amber-500 flex items-center gap-1">
                                            <CheckCircle2 className="h-3 w-3" />
                                            <span>Nothing to backup for now</span>
                                        </div>
                                    )}
                                </div>
                            )}
                        </CardContent>
                        <CardFooter className="flex justify-between bg-muted/40 p-4 mt-auto">
                            <div className="flex gap-1">
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    className="h-8 w-8 p-0"
                                    onClick={() => openEdit(bp)}
                                    disabled={bp.status === 'running'}
                                >
                                    <Edit className="h-4 w-4" />
                                </Button>
                                <Button
                                    variant="destructive"
                                    size="sm"
                                    className="h-8 w-8 p-0"
                                    onClick={() => deleteMutation.mutate(bp._id)}
                                    disabled={bp.status === 'running'}
                                >
                                    <Trash2 className="h-4 w-4" />
                                </Button>
                            </div>

                            {bp.status === 'running' ? (
                                <Button
                                    size="sm"
                                    variant="destructive"
                                    className="h-8 gap-2"
                                    onClick={() => cancelMutation.mutate(bp._id)}
                                >
                                    <Square className="h-3 w-3 fill-current" /> Stop
                                </Button>
                            ) : (
                                <Button
                                    size="sm"
                                    className="h-8 gap-2"
                                    onClick={() => executeMutation.mutate(bp._id)}
                                    disabled={executeMutation.isPending && executeMutation.variables === bp._id}
                                >
                                    {executeMutation.isPending && executeMutation.variables === bp._id ? (
                                        <>
                                            <Loader2 className="h-3 w-3 animate-spin" /> Processing...
                                        </>
                                    ) : (
                                        <>
                                            <Play className="h-4 w-4" /> Run Backup
                                        </>
                                    )}
                                </Button>
                            )}
                        </CardFooter>
                    </Card>
                ))}

                {blueprints?.length === 0 && !isLoading && (
                    <div className="md:col-span-3 flex flex-col items-center justify-center p-10 border rounded-lg border-dashed text-muted-foreground">
                        <FolderSync className="h-10 w-10 mb-4 opacity-50" />
                        <p>No blueprints created yet.</p>
                    </div>
                )}
            </div>

            {/* Create Dialog */}
            <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
                <DialogContent className="sm:max-w-[425px]">
                    <DialogHeader>
                        <DialogTitle>New Backup Blueprint</DialogTitle>
                        <DialogDescription>
                            Configure a set of rules for backing up your files.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-4 py-4">
                        <div className="grid gap-2">
                            <Label>Blueprint Name</Label>
                            <Input value={newName} onChange={e => setNewName(e.target.value)} placeholder="My Camera Backup" />
                        </div>
                        <div className="grid gap-2">
                            <Label>Source Folder Path</Label>
                            <div className="flex gap-2">
                                <Input value={newSource} onChange={e => setNewSource(e.target.value)} placeholder="/mnt/sdcard/DCIM" />
                                <Button variant="outline" size="icon" onClick={() => openPicker('create-source')} title="Browse Folder">
                                    <FolderSync className="h-4 w-4" />
                                </Button>
                            </div>
                        </div>
                        <div className="grid gap-2">
                            <Label>Target Destination Folder</Label>
                            <div className="flex gap-2">
                                <Input
                                    value={newTarget}
                                    onChange={e => setNewTarget(e.target.value)}
                                    placeholder={session?.user?.targetBackupFolder || "/path/to/backup"}
                                />
                                <Button variant="outline" size="icon" onClick={() => openPicker('create-target')} title="Browse Folder">
                                    <FolderSync className="h-4 w-4" />
                                </Button>
                            </div>
                            <p className="text-[10px] text-muted-foreground">
                                Leave empty to use default: {session?.user?.targetBackupFolder}
                            </p>
                        </div>
                        <div className="grid gap-2">
                            <Label>Link to Album (Optional)</Label>
                            <Select value={newAlbumId} onValueChange={setNewAlbumId}>
                                <SelectTrigger>
                                    <SelectValue placeholder="Select an album" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="none">None (Organize Later)</SelectItem>
                                    {albums?.map((album: any) => (
                                        <SelectItem key={album._id} value={album._id}>{album.name}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            <p className="text-[10px] text-muted-foreground">
                                Backed up files will be automatically added to this album.
                            </p>
                        </div>
                        <div className="space-y-2">
                            <Label>File Types</Label>
                            <div className="flex gap-4">
                                <label className="flex items-center gap-2 text-sm">
                                    <input type="checkbox" checked={selectedTypes.images} onChange={e => setSelectedTypes({ ...selectedTypes, images: e.target.checked })} className="accent-primary" />
                                    Images
                                </label>
                                <label className="flex items-center gap-2 text-sm">
                                    <input type="checkbox" checked={selectedTypes.videos} onChange={e => setSelectedTypes({ ...selectedTypes, videos: e.target.checked })} className="accent-primary" />
                                    Videos
                                </label>
                                <label className="flex items-center gap-2 text-sm">
                                    <input type="checkbox" checked={selectedTypes.documents} onChange={e => setSelectedTypes({ ...selectedTypes, documents: e.target.checked })} className="accent-primary" />
                                    Documents
                                </label>
                            </div>
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsCreateOpen(false)}>Cancel</Button>
                        <Button onClick={handleCreate} disabled={createMutation.isPending}>
                            {createMutation.isPending ? 'Saving...' : 'Create Blueprint'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Edit Dialog */}
            <Dialog open={!!editingBlueprint} onOpenChange={(open) => !open && setEditingBlueprint(null)}>
                <DialogContent className="sm:max-w-[425px]">
                    <DialogHeader>
                        <DialogTitle>Edit Blueprint</DialogTitle>
                        <DialogDescription>
                            Update your backup configuration.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-4 py-4">
                        <div className="grid gap-2">
                            <Label>Blueprint Name</Label>
                            <Input value={editName} onChange={e => setEditName(e.target.value)} />
                        </div>
                        <div className="grid gap-2">
                            <Label>Source Folder Path</Label>
                            <div className="flex gap-2">
                                <Input value={editSource} onChange={e => setEditSource(e.target.value)} />
                                <Button variant="outline" size="icon" onClick={() => openPicker('edit-source')} title="Browse Folder">
                                    <FolderSync className="h-4 w-4" />
                                </Button>
                            </div>
                        </div>
                        <div className="grid gap-2">
                            <Label>Target Destination Folder</Label>
                            <div className="flex gap-2">
                                <Input value={editTarget} onChange={e => setEditTarget(e.target.value)} />
                                <Button variant="outline" size="icon" onClick={() => openPicker('edit-target')} title="Browse Folder">
                                    <FolderSync className="h-4 w-4" />
                                </Button>
                            </div>
                        </div>
                        <div className="grid gap-2">
                            <Label>Link to Album (Optional)</Label>
                            <Select value={editAlbumId} onValueChange={setEditAlbumId}>
                                <SelectTrigger>
                                    <SelectValue placeholder="Select an album" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="none">None (Organize Later)</SelectItem>
                                    {albums?.map((album: any) => (
                                        <SelectItem key={album._id} value={album._id}>{album.name}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-2">
                            <Label>File Types</Label>
                            <div className="flex gap-4">
                                <label className="flex items-center gap-2 text-sm">
                                    <input type="checkbox" checked={editTypes.images} onChange={e => setEditTypes({ ...editTypes, images: e.target.checked })} className="accent-primary" />
                                    Images
                                </label>
                                <label className="flex items-center gap-2 text-sm">
                                    <input type="checkbox" checked={editTypes.videos} onChange={e => setEditTypes({ ...editTypes, videos: e.target.checked })} className="accent-primary" />
                                    Videos
                                </label>
                                <label className="flex items-center gap-2 text-sm">
                                    <input type="checkbox" checked={editTypes.documents} onChange={e => setEditTypes({ ...editTypes, documents: e.target.checked })} className="accent-primary" />
                                    Documents
                                </label>
                            </div>
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setEditingBlueprint(null)}>Cancel</Button>
                        <Button onClick={handleUpdate} disabled={updateMutation.isPending}>
                            {updateMutation.isPending ? 'Saving...' : 'Save Changes'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
            <FolderPicker
                open={pickerOpen}
                onOpenChange={setPickerOpen}
                onSelect={handlePickerSelect}
                title={pickerMode?.includes('source') ? "Select Source Folder" : "Select Target Folder"}
            />
        </div>
    )
}
