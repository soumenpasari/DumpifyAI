"use client"

import { useState, use } from "react"
import { useSession } from "next-auth/react"
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { ArrowLeft, Plus, Check, Loader2, Image as ImageIcon, FileText, Filter, X, Play, Download, FolderSync, Trash2 } from "lucide-react"
import { useRouter } from "next/navigation"

import { Button } from "@/components/ui/button"
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog"
import toast from "react-hot-toast"
import { ScrollArea } from "@/components/ui/scroll-area"
import { MediaLightbox } from "@/components/media-lightbox"
import { Input } from "@/components/ui/input"
import { Progress } from "@/components/ui/progress"
import { FolderPicker } from "@/components/folder-picker"
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"

export default function AlbumDetailPage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = use(params)
    const { data: session } = useSession()
    const router = useRouter()
    const queryClient = useQueryClient()

    // Add Files State
    const [isAddOpen, setIsAddOpen] = useState(false)
    const [selectedFiles, setSelectedFiles] = useState<Set<string>>(new Set())
    const [selectedMediaId, setSelectedMediaId] = useState<string | null>(null)
    const [albumPage, setAlbumPage] = useState(1)

    // Remove Files State
    const [isRemoveOpen, setIsRemoveOpen] = useState(false)
    const [filesToRemove, setFilesToRemove] = useState<Set<string>>(new Set())
    const [removePage, setRemovePage] = useState(1)

    // Folder Picker State
    const [pickerOpen, setPickerOpen] = useState(false)

    // Export State
    const [isExportOpen, setIsExportOpen] = useState(false)
    const [exportPath, setExportPath] = useState("")
    const [exportProgress, setExportProgress] = useState(0)
    const [exportStatus, setExportStatus] = useState<'idle' | 'exporting' | 'completed' | 'error'>('idle')
    const [exportLog, setExportLog] = useState("")

    const handleExport = async () => {
        if (!exportPath) {
            toast.error("Please enter a target path")
            return
        }
        setExportStatus('exporting')
        setExportProgress(0)
        setExportLog("Starting export...")

        try {
            const response = await fetch(`/api/albums/${id}/export`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ targetPath: exportPath, username: session?.user?.username })
            })

            const reader = response.body?.getReader()
            const decoder = new TextDecoder()
            if (!reader) throw new Error("Failed to start stream")

            while (true) {
                const { done, value } = await reader.read()
                if (done) break

                const chunk = decoder.decode(value, { stream: true })
                const lines = chunk.split('\n').filter(Boolean)

                for (const line of lines) {
                    try {
                        const data = JSON.parse(line)
                        if (data.type === 'start') {
                            setExportLog(`Found ${data.total} files...`)
                        } else if (data.type === 'progress') {
                            const percent = Math.round((data.current / data.total) * 100)
                            setExportProgress(percent)
                            setExportLog(`Exporting: ${data.filename}`)
                        } else if (data.type === 'complete') {
                            setExportStatus('completed')
                            setExportLog(`Done! Sent to: ${data.path}`)
                            toast.success("Export completed successfully")
                        } else if (data.type === 'error') {
                            setExportLog(`Error: ${data.message} (${data.filename})`)
                        } else if (data.type === 'fatal') {
                            throw new Error(data.message)
                        }
                    } catch (e) {
                        console.error("Parse error", e)
                    }
                }
            }
        } catch (error: any) {
            setExportStatus('error')
            setExportLog(`Export failed: ${error.message}`)
            toast.error("Export failed")
        }
    }

    // Fetch Album Details
    const { data: album } = useQuery({
        queryKey: ['album', id],
        queryFn: async () => {
            const res = await fetch(`/api/albums/${id}?username=${session?.user?.username}`)
            if (!res.ok) throw new Error("Failed to fetch album")
            return res.json()
        },
        enabled: !!session?.user?.username
    })

    // Fetch Album Files
    const { data: files, isLoading } = useQuery({
        queryKey: ['album-files', id, albumPage],
        queryFn: async () => {
            const res = await fetch(`/api/albums/${id}/files?username=${session?.user?.username}&page=${albumPage}&limit=24`)
            if (!res.ok) throw new Error("Failed to fetch files")
            return res.json()
        },
        enabled: !!session?.user?.username
    })

    // Fetch Files for Remove Picker
    const { data: removeFilesList } = useQuery({
        queryKey: ['album-files-remove', id, removePage],
        queryFn: async () => {
            const res = await fetch(`/api/albums/${id}/files?username=${session?.user?.username}&page=${removePage}&limit=32`)
            if (!res.ok) throw new Error("Failed to fetch files for removal")
            return res.json()
        },
        enabled: !!session?.user?.username && isRemoveOpen
    })

    // Picker Filter State
    const [pickerType, setPickerType] = useState("all")
    const [pickerFace, setPickerFace] = useState("all")
    const [pickerScene, setPickerScene] = useState("all")
    const [pickerSearch, setPickerSearch] = useState("")
    const [pickerYear, setPickerYear] = useState("all")
    const [pickerMonth, setPickerMonth] = useState("all")
    const [pickerPage, setPickerPage] = useState(1)
    const [showFilters, setShowFilters] = useState(false)

    // Fetch Filter Options
    const { data: scenes } = useQuery({
        queryKey: ['scenes', session?.user?.username],
        queryFn: async () => {
            const res = await fetch(`/api/media/scenes?username=${session?.user?.username}`);
            return res.json();
        },
        enabled: !!session?.user?.username && isAddOpen
    });

    const { data: faces } = useQuery({
        queryKey: ['faces-list', session?.user?.username],
        queryFn: async () => {
            const res = await fetch(`/api/media/faces?username=${session?.user?.username}&limit=100`);
            return res.json();
        },
        enabled: !!session?.user?.username && isAddOpen
    });

    // Fetch ALL Files for Picker (Filtered)
    const { data: allFiles } = useQuery({
        queryKey: ['all-media-picker', session?.user?.username, pickerType, pickerFace, pickerScene, pickerSearch, pickerYear, pickerMonth, pickerPage],
        queryFn: async () => {
            const params = new URLSearchParams({
                username: session?.user?.username || '',
                limit: '32',
                page: pickerPage.toString(),
                type: pickerType
            });
            if (pickerSearch) params.append('search', pickerSearch);
            if (pickerFace && pickerFace !== 'all') params.append('faceGroupId', pickerFace);
            if (pickerScene && pickerScene !== 'all') params.append('scene', pickerScene);
            if (pickerYear && pickerYear !== 'all') params.append('year', pickerYear);
            if (pickerMonth && pickerMonth !== 'all') params.append('month', pickerMonth);

            const res = await fetch(`/api/media?${params.toString()}`)
            if (!res.ok) throw new Error("Failed to fetch media")
            return res.json()
        },
        enabled: isAddOpen
    })

    // Add Files Mutation
    const addFilesMutation = useMutation({
        mutationFn: async (mediaIds: string[]) => {
            const res = await fetch(`/api/albums/${id}/add`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    username: session?.user?.username,
                    mediaIds
                })
            })
            if (!res.ok) throw new Error("Failed to add files")
            return res.json()
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['album-files', id] })
            queryClient.invalidateQueries({ queryKey: ['albums'] }) // Update stats
            setIsAddOpen(false)
            setSelectedFiles(new Set())
            toast.success("Files added to album")
        },
        onError: () => toast.error("Failed to add files")
    })

    const [contextMenu, setContextMenu] = useState<{ x: number, y: number, fileId: string } | null>(null)

    const handleContextMenu = (e: React.MouseEvent, fileId: string) => {
        e.preventDefault()
        setContextMenu({ x: e.clientX, y: e.clientY, fileId })
    }

    // Remove File Mutation
    const removeFileMutation = useMutation({
        mutationFn: async (fileIds: string[]) => {
            const res = await fetch(`/api/albums/${id}/remove`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    username: session?.user?.username,
                    mediaIds: fileIds
                })
            })
            if (!res.ok) throw new Error("Failed to remove file")
            return res.json()
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['album-files', id] })
            queryClient.invalidateQueries({ queryKey: ['albums'] })
            setContextMenu(null)
            toast.success("File removed from album")
        },
        onError: () => toast.error("Failed to remove file")
    })

    const toggleSelection = (fileId: string) => {
        const next = new Set(selectedFiles)
        if (next.has(fileId)) next.delete(fileId)
        else next.add(fileId)
        setSelectedFiles(next)
    }

    const handleAdd = () => {
        if (selectedFiles.size === 0) return
        addFilesMutation.mutate(Array.from(selectedFiles))
    }

    const toggleRemoveSelection = (fileId: string) => {
        const next = new Set(filesToRemove)
        if (next.has(fileId)) next.delete(fileId)
        else next.add(fileId)
        setFilesToRemove(next)
    }

    const handleRemoveBatch = () => {
        if (filesToRemove.size === 0) return
        removeFileMutation.mutate(Array.from(filesToRemove), {
            onSuccess: () => {
                setIsRemoveOpen(false)
                setFilesToRemove(new Set())
            }
        });
    }

    return (
        <div className="space-y-6 h-full flex flex-col">
            {/* Header */}
            <div className="flex items-center justify-between shrink-0">
                <div className="flex items-center gap-6">
                    <Button variant="ghost" size="icon" onClick={() => router.back()}>
                        <ArrowLeft className="h-4 w-4" />
                    </Button>
                    <div>
                        <h1 className="text-2xl font-bold tracking-tight">{album?.name || "Album"}</h1>
                        <p className="text-sm text-muted-foreground">{files?.pagination?.total || 0} items</p>
                    </div>
                </div>

                {/* Toolbar Buttons Group - Left Side */}
                <div className="flex items-center gap-2">
                    <Button onClick={() => setIsAddOpen(true)} className="gap-2">
                        <Plus className="h-4 w-4" /> Add Files
                    </Button>
                    <Button variant="destructive" onClick={() => setIsRemoveOpen(true)} className="gap-2">
                        <Trash2 className="h-4 w-4" /> Remove Files
                    </Button>
                    <Button variant="outline" onClick={() => setIsExportOpen(true)} className="gap-2">
                        <Download className="h-4 w-4" /> Export
                    </Button>
                </div>
            </div>

            {/* Content Grid */}
            {isLoading ? (
                <div className="flex-1 flex items-center justify-center">
                    <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                </div>
            ) : files?.data?.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center border-2 border-dashed rounded-lg m-4">
                    <ImageIcon className="h-12 w-12 text-muted-foreground mb-4 opacity-50" />
                    <p className="text-muted-foreground">This album is empty.</p>
                    <Button variant="link" onClick={() => setIsAddOpen(true)}>Add your first photo</Button>
                </div>
            ) : (
                <div className="space-y-4 pb-10">
                    <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8 gap-4 relative" onClick={() => setContextMenu(null)}>
                        {files?.data?.map((file: any) => (
                            <div key={file._id}
                                className="aspect-square relative group rounded-md overflow-hidden bg-muted cursor-pointer border hover:border-primary/50 transition-colors"
                                onClick={() => setSelectedMediaId(file._id)}
                                onContextMenu={(e) => handleContextMenu(e, file._id)}
                            >
                                {file.fileType === 'video' ? (
                                    <video
                                        src={`/api/media/${file._id}/file?username=${session?.user?.username}`}
                                        className="object-cover w-full h-full"
                                        muted
                                        preload="metadata"
                                        onMouseOver={(e) => e.currentTarget.play()}
                                        onMouseOut={(e) => {
                                            e.currentTarget.pause();
                                            e.currentTarget.currentTime = 0;
                                        }}
                                    />
                                ) : file.fileType === 'document' ? (
                                    <div className="flex flex-col items-center justify-center w-full h-full p-2 bg-secondary/20">
                                        <FileText className="h-12 w-12 text-muted-foreground mb-2" />
                                        <p className="text-xs text-center font-medium line-clamp-3 break-all text-muted-foreground">{file.originalName}</p>
                                    </div>
                                ) : (
                                    <img
                                        src={`/api/media/${file._id}/thumbnail?username=${session?.user?.username}`}
                                        alt={file.originalName}
                                        className="object-cover w-full h-full"
                                        loading="lazy"
                                    />
                                )}
                            </div>
                        ))}
                    </div>
                    {/* Album View Pagination */}
                    {(files?.pagination?.totalPages || 1) > 1 && (
                        <div className="flex items-center justify-center gap-4 py-4">
                            <Button
                                variant="outline"
                                size="sm"
                                disabled={albumPage <= 1}
                                onClick={() => setAlbumPage(p => p - 1)}
                            >
                                Previous
                            </Button>
                            <span className="text-sm">
                                Page {albumPage} of {files?.pagination?.totalPages}
                            </span>
                            <Button
                                variant="outline"
                                size="sm"
                                disabled={albumPage >= (files?.pagination?.totalPages || 1)}
                                onClick={() => setAlbumPage(p => p + 1)}
                            >
                                Next
                            </Button>
                        </div>
                    )}
                </div>
            )}

            {/* Context Menu */}
            {contextMenu && (
                <div
                    className="fixed z-50 bg-popover text-popover-foreground border rounded-md shadow-md p-1 min-w-[160px]"
                    style={{ top: contextMenu.y, left: contextMenu.x }}
                    onClick={(e) => e.stopPropagation()}
                >
                    <button
                        className="w-full flex items-center gap-2 px-2 py-1.5 text-sm hover:bg-muted rounded-sm text-red-500 cursor-pointer"
                        onClick={() => {
                            if (contextMenu.fileId) removeFileMutation.mutate([contextMenu.fileId]);
                        }}
                    >
                        Remove from Album
                    </button>
                </div>
            )}

            {/* Lightbox */}
            <MediaLightbox
                files={files?.data || []}
                selectedMediaId={selectedMediaId}
                onClose={() => setSelectedMediaId(null)}
                onSelectedMediaIdChange={setSelectedMediaId}
                onDataUpdate={() => queryClient.invalidateQueries({ queryKey: ['album-files', id] })}
            />

            {/* Add Files Dialog */}
            <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
                <DialogContent className="!max-w-[60vw] !w-[60vw] h-[85vh] flex flex-col p-0">
                    <DialogHeader className="px-6 py-4 border-b shrink-0 flex flex-row items-center justify-between">
                        <div>
                            <DialogTitle>Add to {album?.name}</DialogTitle>
                            <DialogDescription>
                                Select files to add.
                            </DialogDescription>
                        </div>
                        <div className="flex items-center gap-2">
                            {selectedFiles.size > 0 && (
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => {
                                        if (!allFiles?.data) return;

                                        const pageFileIds = allFiles.data.map((f: any) => f._id);
                                        const allSelectedProxy = pageFileIds.every((id: string) => selectedFiles.has(id));

                                        const next = new Set(selectedFiles);
                                        if (allSelectedProxy) {
                                            // Deselect all on this page
                                            pageFileIds.forEach((id: string) => next.delete(id));
                                        } else {
                                            // Select all on this page
                                            pageFileIds.forEach((id: string) => next.add(id));
                                        }
                                        setSelectedFiles(next);
                                    }}
                                    className="gap-2"
                                >
                                    <Check className="h-4 w-4" />
                                    {allFiles?.data && allFiles.data.every((f: any) => selectedFiles.has(f._id))
                                        ? "Deselect All"
                                        : "Select All"}
                                </Button>
                            )}
                            <Button
                                variant={showFilters ? "secondary" : "ghost"}
                                size="sm"
                                onClick={() => setShowFilters(!showFilters)}
                                className="gap-2"
                            >
                                <Filter className="h-4 w-4" />
                                Filters
                            </Button>
                        </div>
                    </DialogHeader>

                    {/* Picker Filters */}
                    {showFilters && (
                        <div className="flex flex-wrap items-center gap-2 px-6 py-2 border-b bg-muted/10 shrink-0 animate-in slide-in-from-top-2">
                            <div className="relative w-[200px]">
                                <Input
                                    placeholder="Search..."
                                    className="h-8"
                                    value={pickerSearch}
                                    onChange={(e) => { setPickerSearch(e.target.value); setPickerPage(1); }}
                                />
                            </div>

                            <Select value={pickerType} onValueChange={(v) => { setPickerType(v); setPickerPage(1); }}>
                                <SelectTrigger className="w-[100px] h-8 text-xs">
                                    <SelectValue placeholder="Type" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">All Types</SelectItem>
                                    <SelectItem value="image">Images</SelectItem>
                                    <SelectItem value="video">Videos</SelectItem>
                                    <SelectItem value="document">Documents</SelectItem>
                                </SelectContent>
                            </Select>

                            <Select value={pickerFace} onValueChange={(v) => { setPickerFace(v); setPickerPage(1); }}>
                                <SelectTrigger className="w-[100px] h-8 text-xs">
                                    <SelectValue placeholder="Person" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">All People</SelectItem>
                                    {faces?.items?.map((face: any) => (
                                        <SelectItem key={face._id} value={face._id}>
                                            {face.name || `Person ${face._id.substring(0, 4)}`}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>

                            <Select value={pickerScene} onValueChange={(v) => { setPickerScene(v); setPickerPage(1); }}>
                                <SelectTrigger className="w-[100px] h-8 text-xs">
                                    <SelectValue placeholder="Scene" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">All Scenes</SelectItem>
                                    {scenes?.map((s: any) => (
                                        <SelectItem key={s._id} value={s._id}>
                                            {s._id} ({s.count})
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>

                            <Select value={pickerYear} onValueChange={(v) => { setPickerYear(v); setPickerPage(1); }}>
                                <SelectTrigger className="w-[80px] h-8 text-xs">
                                    <SelectValue placeholder="Year" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">Year</SelectItem>
                                    {Array.from({ length: 10 }, (_, i) => new Date().getFullYear() - i).map(year => (
                                        <SelectItem key={year} value={year.toString()}>{year}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>

                            <Select value={pickerMonth} onValueChange={(v) => { setPickerMonth(v); setPickerPage(1); }} disabled={pickerYear === 'all'}>
                                <SelectTrigger className="w-[80px] h-8 text-xs">
                                    <SelectValue placeholder="Month" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">Month</SelectItem>
                                    {["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].map((m, i) => (
                                        <SelectItem key={m} value={(i + 1).toString()}>{m}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>

                            <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 ml-auto"
                                title="Clear Filters"
                                onClick={() => {
                                    setPickerType("all");
                                    setPickerFace("all");
                                    setPickerScene("all");
                                    setPickerSearch("");
                                    setPickerYear("all");
                                    setPickerMonth("all");
                                    setPickerPage(1);
                                }}
                            >
                                <X className="h-4 w-4" />
                            </Button>
                        </div>
                    )}

                    <div className="flex-1 overflow-hidden relative bg-muted/5">
                        {/* Simple Picker Grid */}
                        <ScrollArea className="h-full">
                            {allFiles?.data?.length === 0 ? (
                                <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
                                    <p>No files found matching filters</p>
                                </div>
                            ) : (
                                <div className="grid grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8 gap-3 p-4">
                                    {allFiles?.data?.map((file: any) => {
                                        const isSelected = selectedFiles.has(file._id);
                                        return (
                                            <div
                                                key={file._id}
                                                className={`aspect-square relative cursor-pointer rounded-md overflow-hidden border-2 transition-all group ${isSelected ? 'border-primary' : 'border-transparent'}`}
                                                onClick={() => toggleSelection(file._id)}
                                                title={file.originalName}
                                            >
                                                {file.fileType === 'video' ? (
                                                    <video
                                                        src={`/api/media/${file._id}/file?username=${session?.user?.username}`}
                                                        className={`w-full h-full object-cover ${isSelected ? 'opacity-70' : ''}`}
                                                        muted
                                                        preload="metadata"
                                                        onMouseOver={(e) => e.currentTarget.play()}
                                                        onMouseOut={(e) => {
                                                            e.currentTarget.pause();
                                                            e.currentTarget.currentTime = 0;
                                                        }}
                                                    />
                                                ) : file.fileType === 'document' ? (
                                                    <div className={`w-full h-full flex flex-col items-center justify-center bg-secondary/20 p-2 ${isSelected ? 'opacity-70' : ''}`}>
                                                        <FileText className="h-8 w-8 text-muted-foreground" />
                                                    </div>
                                                ) : (
                                                    <img
                                                        src={`/api/media/${file._id}/thumbnail?username=${session?.user?.username}`}
                                                        className={`w-full h-full object-cover ${isSelected ? 'opacity-70' : ''}`}
                                                        loading="lazy"
                                                    />
                                                )}

                                                {/* Selection Overlay */}
                                                {isSelected && (
                                                    <div className="absolute inset-0 flex items-center justify-center">
                                                        <div className="bg-primary text-primary-foreground rounded-full p-1">
                                                            <Check className="h-4 w-4" />
                                                        </div>
                                                    </div>
                                                )}

                                                {/* Type Icon */}
                                                <div className="absolute top-1 right-1 pointer-events-none opacity-50">
                                                    {file.fileType === 'video' && <Play className="h-3 w-3 text-white fill-white shadow-sm" />}
                                                </div>
                                            </div>
                                        )
                                    })}
                                </div>
                            )}
                        </ScrollArea>
                    </div>

                    <DialogFooter className="px-6 py-4 border-t flex items-center justify-between shrink-0 bg-background">
                        <div className="flex items-center gap-4">
                            <span className="text-sm text-muted-foreground">
                                {selectedFiles.size} selected
                            </span>

                            {/* Pagination */}
                            {(allFiles?.pagination?.totalPages || 1) > 1 && (
                                <div className="flex items-center gap-2">
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        disabled={pickerPage <= 1}
                                        onClick={() => setPickerPage(p => p - 1)}
                                    >
                                        Prev
                                    </Button>
                                    <span className="text-xs">
                                        Page {pickerPage} of {allFiles?.pagination?.totalPages}
                                    </span>
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        disabled={pickerPage >= (allFiles?.pagination?.totalPages || 1)}
                                        onClick={() => setPickerPage(p => p + 1)}
                                    >
                                        Next
                                    </Button>
                                </div>
                            )}
                        </div>

                        <div className="flex gap-2">
                            <Button variant="outline" onClick={() => setIsAddOpen(false)}>Cancel</Button>
                            <Button onClick={handleAdd} disabled={addFilesMutation.isPending || selectedFiles.size === 0}>
                                {addFilesMutation.isPending ? "Adding..." : "Done"}
                            </Button>
                        </div>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Export Dialog */}
            <Dialog open={isExportOpen} onOpenChange={(open) => {
                if (!open && exportStatus === 'exporting') return; // Prevent closing while exporting
                setIsExportOpen(open);
                if (!open) {
                    // Reset state when closed (optional, or keep it to show result)
                    if (exportStatus === 'completed' || exportStatus === 'error') {
                        setExportStatus('idle')
                        setExportProgress(0)
                        setExportLog("")
                    }
                }
            }}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Export Album</DialogTitle>
                        <DialogDescription>
                            Copy all files from this album to a local folder.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-4 py-4">
                        <div className="space-y-2">
                            <label className="text-sm font-medium">Export to</label>
                            <div className="flex gap-2">
                                <Input
                                    placeholder="/home/user/Documents/MyAlbum"
                                    value={exportPath}
                                    onChange={(e) => setExportPath(e.target.value)}
                                    disabled={exportStatus === 'exporting'}
                                />
                                <Button variant="outline" size="icon" onClick={() => setPickerOpen(true)} disabled={exportStatus === 'exporting'} title="Browse Folder">
                                    <FolderSync className="h-4 w-4" />
                                </Button>
                            </div>
                            <p className="text-xs text-muted-foreground">Files will be copied to a subfolder named "{album?.name}" inside this path.</p>
                        </div>

                        {(exportStatus !== 'idle') && (
                            <div className="space-y-2">
                                <div className="flex justify-between text-xs">
                                    <span>Progress</span>
                                    <span>{exportProgress}%</span>
                                </div>
                                <Progress value={exportProgress} className="h-2" />
                                <p className="text-xs text-muted-foreground font-mono truncate">{exportLog}</p>
                            </div>
                        )}
                    </div>

                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsExportOpen(false)} disabled={exportStatus === 'exporting'}>
                            Close
                        </Button>
                        <Button onClick={handleExport} disabled={exportStatus === 'exporting' || !exportPath}>
                            {exportStatus === 'exporting' ? (
                                <>
                                    <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Exporting...
                                </>
                            ) : exportStatus === 'completed' ? "Export Again" : "Start Export"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Remove Files Dialog */}
            <Dialog open={isRemoveOpen} onOpenChange={setIsRemoveOpen}>
                <DialogContent className="!max-w-[60vw] !w-[60vw] h-[85vh] flex flex-col p-0">
                    <DialogHeader className="px-6 py-4 border-b shrink-0 flex flex-row items-center justify-between">
                        <div>
                            <DialogTitle>Remove from {album?.name}</DialogTitle>
                            <DialogDescription>
                                Select files to remove from this album.
                            </DialogDescription>
                        </div>
                        <div className="flex items-center gap-2">
                            {filesToRemove.size > 0 && (
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => {
                                        if (!removeFilesList?.data) return;
                                        const pageFileIds = removeFilesList.data.map((f: any) => f._id);
                                        const allSelectedProxy = pageFileIds.every((id: string) => filesToRemove.has(id));
                                        const next = new Set(filesToRemove);
                                        if (allSelectedProxy) {
                                            pageFileIds.forEach((id: string) => next.delete(id));
                                        } else {
                                            pageFileIds.forEach((id: string) => next.add(id));
                                        }
                                        setFilesToRemove(next);
                                    }}
                                    className="gap-2"
                                >
                                    <Check className="h-4 w-4" />
                                    {removeFilesList?.data && removeFilesList.data.every((f: any) => filesToRemove.has(f._id))
                                        ? "Deselect All"
                                        : "Select All"}
                                </Button>
                            )}
                        </div>
                    </DialogHeader>

                    <div className="flex-1 overflow-hidden relative bg-muted/5">
                        <ScrollArea className="h-full">
                            {removeFilesList?.data?.length === 0 ? (
                                <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
                                    <p>No files found in album</p>
                                </div>
                            ) : (
                                <div className="grid grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8 gap-3 p-4">
                                    {removeFilesList?.data?.map((file: any) => {
                                        const isSelected = filesToRemove.has(file._id);
                                        return (
                                            <div
                                                key={file._id}
                                                className={`aspect-square relative cursor-pointer rounded-md overflow-hidden border-2 transition-all group ${isSelected ? 'border-destructive' : 'border-transparent'}`}
                                                onClick={() => toggleRemoveSelection(file._id)}
                                                title={file.originalName}
                                            >
                                                {file.fileType === 'video' ? (
                                                    <video
                                                        src={`/api/media/${file._id}/file?username=${session?.user?.username}`}
                                                        className={`w-full h-full object-cover ${isSelected ? 'opacity-70' : ''}`}
                                                        muted
                                                        preload="metadata"
                                                    />
                                                ) : file.fileType === 'document' ? (
                                                    <div className={`w-full h-full flex flex-col items-center justify-center bg-secondary/20 p-2 ${isSelected ? 'opacity-70' : ''}`}>
                                                        <FileText className="h-8 w-8 text-muted-foreground" />
                                                    </div>
                                                ) : (
                                                    <img
                                                        src={`/api/media/${file._id}/thumbnail?username=${session?.user?.username}`}
                                                        className={`w-full h-full object-cover ${isSelected ? 'opacity-70' : ''}`}
                                                        loading="lazy"
                                                    />
                                                )}

                                                {isSelected && (
                                                    <div className="absolute inset-0 flex items-center justify-center">
                                                        <div className="bg-destructive text-destructive-foreground rounded-full p-1">
                                                            <Trash2 className="h-4 w-4" />
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        )
                                    })}
                                </div>
                            )}
                        </ScrollArea>
                    </div>

                    <DialogFooter className="px-6 py-4 border-t flex items-center justify-between shrink-0 bg-background">
                        <div className="flex items-center gap-4">
                            <span className="text-sm text-muted-foreground">
                                {filesToRemove.size} selected
                            </span>

                            {(removeFilesList?.pagination?.totalPages || 1) > 1 && (
                                <div className="flex items-center gap-2">
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        disabled={removePage <= 1}
                                        onClick={() => setRemovePage(p => p - 1)}
                                    >
                                        Prev
                                    </Button>
                                    <span className="text-xs">
                                        Page {removePage} of {removeFilesList?.pagination?.totalPages}
                                    </span>
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        disabled={removePage >= (removeFilesList?.pagination?.totalPages || 1)}
                                        onClick={() => setRemovePage(p => p + 1)}
                                    >
                                        Next
                                    </Button>
                                </div>
                            )}
                        </div>

                        <div className="flex gap-2">
                            <Button variant="outline" onClick={() => setIsRemoveOpen(false)}>Cancel</Button>
                            <Button variant="destructive" onClick={handleRemoveBatch} disabled={removeFileMutation.isPending || filesToRemove.size === 0}>
                                {removeFileMutation.isPending ? "Removing..." : "Remove"}
                            </Button>
                        </div>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <FolderPicker
                open={pickerOpen}
                onOpenChange={setPickerOpen}
                onSelect={(path) => {
                    if (path) setExportPath(path);
                }}
                title="Select Export Folder"
            />
        </div>
    )
}

