"use client"

import { useState, useEffect } from "react"
import { useSession } from "next-auth/react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Star, Play, FileText, Image as ImageIcon, BrainCircuit, X, Loader2, ChevronLeft, ChevronRight, Info, Pencil, Check } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
    Dialog,
    DialogContent,
    DialogTitle,
} from "@/components/ui/dialog"
import toast from "react-hot-toast"

// Helper to format bytes
function formatBytes(bytes: number, decimals = 2) {
    if (!+bytes) return '0 Bytes'
    const k = 1024
    const dm = decimals < 0 ? 0 : decimals
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB']
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`
}

interface MediaLightboxProps {
    files: any[]; // Replace with proper type if available
    selectedMediaId: string | null;
    onClose: () => void;
    onSelectedMediaIdChange: (id: string) => void;
    onDataUpdate?: () => void;
}

export function MediaLightbox({ files, selectedMediaId, onClose, onSelectedMediaIdChange, onDataUpdate }: MediaLightboxProps) {
    const { data: session } = useSession()
    const queryClient = useQueryClient()

    // Internal UI State
    const [showInfo, setShowInfo] = useState(false)
    const [isMediaLoading, setIsMediaLoading] = useState(true)
    const [editingGroupId, setEditingGroupId] = useState<string | null>(null)
    const [editingName, setEditingName] = useState("")

    const selectedFile = files.find((f: any) => f._id === selectedMediaId);

    // Navigation Logic
    const currentIndex = files.findIndex((f: any) => f._id === selectedMediaId);
    const hasNext = currentIndex >= 0 && currentIndex < files.length - 1;
    const hasPrev = currentIndex > 0;

    const handleNext = () => {
        if (hasNext) {
            onSelectedMediaIdChange(files[currentIndex + 1]._id);
        }
    };

    const handlePrev = () => {
        if (hasPrev) {
            onSelectedMediaIdChange(files[currentIndex - 1]._id);
        }
    };

    // Reset loading on file change
    useEffect(() => {
        if (selectedMediaId) {
            setIsMediaLoading(true)
        }
    }, [selectedMediaId])

    // Keyboard Navigation
    useEffect(() => {
        if (!selectedMediaId) return;

        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'ArrowRight') handleNext();
            if (e.key === 'ArrowLeft') handlePrev();
            // Escape is handled by Dialog onOpenChange, but we can double check
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [selectedMediaId, currentIndex, hasNext, hasPrev]);

    // Mutations
    const renameGroupMutation = useMutation({
        mutationFn: async ({ id, name }: { id: string, name: string }) => {
            const res = await fetch(`/api/media/face-groups/${id}?username=${session?.user?.username}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ name })
            })
            if (!res.ok) throw new Error("Failed to rename")
            return res.json()
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['media'] })
            queryClient.invalidateQueries({ queryKey: ['dashboard-recent'] }) // Invalidate dashboard queries too
            queryClient.invalidateQueries({ queryKey: ['dashboard-top'] })
            if (onDataUpdate) onDataUpdate()
            setEditingGroupId(null)
            toast.success("Renamed successfully")
        },
        onError: () => toast.error("Failed to rename")
    })

    const rateMutation = useMutation({
        mutationFn: async ({ id, rating }: { id: string, rating: number }) => {
            const res = await fetch(`/api/media/${id}/rating?username=${session?.user?.username}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ rating })
            })
            if (!res.ok) throw new Error("Failed to rate")
            return res.json()
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['media'] })
            queryClient.invalidateQueries({ queryKey: ['dashboard-recent'] })
            queryClient.invalidateQueries({ queryKey: ['dashboard-top'] })
            queryClient.invalidateQueries({ queryKey: ['dashboard-ratings'] })
            if (onDataUpdate) onDataUpdate()
        }
    })

    if (!selectedFile) return null;

    return (
        <Dialog open={!!selectedFile} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="!w-fit !max-w-[98vw] !h-fit !max-h-[98vh] p-0 overflow-hidden bg-transparent border-none shadow-none flex items-center justify-center outline-none">
                <div className="flex h-fit bg-black rounded-lg overflow-hidden ring-1 ring-white/10 shadow-2xl max-h-[95vh]">

                    {/* Main View Area */}
                    <div className="relative flex flex-col items-center justify-center bg-black min-w-[300px] shrink overflow-hidden">

                        {/* Header Overlay */}
                        <div className="absolute top-0 left-0 right-0 p-4 z-50 flex justify-between items-start pointer-events-none bg-gradient-to-b from-black/80 to-transparent">
                            <DialogTitle className="text-white text-lg font-medium drop-shadow-md truncate max-w-[70%]">{selectedFile?.originalName}</DialogTitle>
                            <div className="flex gap-2 pointer-events-auto">
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    className={`h-8 w-8 text-white hover:bg-white/20 rounded-full ${showInfo ? 'bg-white/20' : ''}`}
                                    onClick={() => setShowInfo(!showInfo)}
                                    title="Toggle Info Panel"
                                >
                                    <Info className="h-5 w-5" />
                                </Button>
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8 text-white hover:bg-white/20 rounded-full"
                                    onClick={onClose}
                                >
                                    <X className="h-5 w-5" />
                                </Button>
                            </div>
                        </div>

                        {/* Media Content */}
                        <div className="flex items-center justify-center relative min-h-[300px] min-w-[300px] bg-black">
                            {/* Navigation Buttons */}
                            {hasPrev && (
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    className="absolute left-4 top-1/2 -translate-y-1/2 z-50 text-white bg-black/40 hover:bg-black/80 rounded-full h-12 w-12 transition-all backdrop-blur-sm border border-white/10"
                                    onClick={(e) => { e.stopPropagation(); handlePrev(); }}
                                >
                                    <ChevronLeft className="h-8 w-8" />
                                </Button>
                            )}
                            {hasNext && (
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    className="absolute right-4 top-1/2 -translate-y-1/2 z-50 text-white bg-black/40 hover:bg-black/80 rounded-full h-12 w-12 transition-all backdrop-blur-sm border border-white/10"
                                    onClick={(e) => { e.stopPropagation(); handleNext(); }}
                                >
                                    <ChevronRight className="h-8 w-8" />
                                </Button>
                            )}

                            {isMediaLoading && (selectedFile?.fileType === 'image' || selectedFile?.fileType === 'video') && (
                                <div className="absolute inset-0 flex items-center justify-center z-0">
                                    <Loader2 className="h-10 w-10 animate-spin text-white/50" />
                                </div>
                            )}

                            {selectedFile?.fileType === 'image' && (
                                <img
                                    src={`/api/media/${selectedFile._id}/file?username=${session?.user?.username}`}
                                    alt={selectedFile.originalName}
                                    className={`w-auto h-auto max-w-[${showInfo ? '65vw' : '90vw'}] max-h-[85vh] object-contain transition-all duration-300 ${isMediaLoading ? 'opacity-0' : 'opacity-100'}`}
                                    onLoad={() => setIsMediaLoading(false)}
                                />
                            )}
                            {selectedFile?.fileType === 'video' && (
                                <video
                                    src={`/api/media/${selectedFile._id}/file?username=${session?.user?.username}`}
                                    controls
                                    autoPlay
                                    className={`w-auto h-auto max-w-[${showInfo ? '65vw' : '90vw'}] max-h-[85vh] object-contain transition-opacity duration-300 ${isMediaLoading ? 'opacity-0' : 'opacity-100'}`}
                                    onLoadedData={() => setIsMediaLoading(false)}
                                />
                            )}
                            {selectedFile?.fileType === 'document' && (
                                <div className="w-[400px] h-[300px] flex flex-col items-center justify-center text-white p-6">
                                    <FileText className="h-20 w-20 text-gray-500 mb-4" />
                                    <p className="text-center">Document Preview Not Supported</p>
                                    <Button variant="outline" className="mt-4" onClick={() => window.open(`/api/media/${selectedFile._id}/file?username=${session?.user?.username}`, '_blank')}>View</Button>
                                </div>
                            )}
                        </div>

                        {/* Rating Footer (Static) */}
                        <div className="w-full p-4 bg-black border-t border-white/10 flex items-center justify-center shrink-0 z-50">
                            <div className="flex gap-2">
                                {[1, 2, 3, 4, 5].map((star) => (
                                    <Star
                                        key={star}
                                        className={`h-6 w-6 cursor-pointer transition-colors ${selectedFile?.rating >= star ? "fill-yellow-400 text-yellow-400" : "text-gray-600 hover:text-yellow-200"}`}
                                        onClick={() => rateMutation.mutate({ id: selectedFile._id, rating: star })}
                                    />
                                ))}
                            </div>
                        </div>
                    </div>

                    {/* Side Info Panel */}
                    {showInfo && (
                        <div className="w-[400px] max-w-[40vw] bg-zinc-900 border-l border-white/10 flex flex-col overflow-hidden animate-in slide-in-from-right duration-200">
                            <div className="flex items-center justify-between p-4 border-b border-white/10 shrink-0">
                                <h3 className="font-semibold text-white">Details</h3>
                            </div>

                            <div className="overflow-y-auto p-4 space-y-6 flex-1 text-sm text-gray-300 scrollbar-thin scrollbar-thumb-white/10">

                                {/* Basic Info */}
                                <div className="space-y-3">
                                    <div className="grid grid-cols-[100px_1fr] gap-2">
                                        <span className="text-gray-500">Type</span>
                                        <span className="text-white capitalize">{selectedFile?.fileType}</span>
                                    </div>
                                    <div className="grid grid-cols-[100px_1fr] gap-2">
                                        <span className="text-gray-500">Size</span>
                                        <span className="text-white">{formatBytes(selectedFile?.fileSize || 0)}</span>
                                    </div>
                                    <div className="grid grid-cols-[100px_1fr] gap-2">
                                        <span className="text-gray-500">Dimensions</span>
                                        <span className="text-white">
                                            {selectedFile?.metadata?.width ? `${selectedFile.metadata.width} x ${selectedFile.metadata.height}` : 'N/A'}
                                        </span>
                                    </div>
                                    <div className="grid grid-cols-[100px_1fr] gap-2">
                                        <span className="text-gray-500">Date</span>
                                        <span className="text-white">
                                            {selectedFile?.createdAt ? new Date(selectedFile.createdAt).toLocaleDateString() : 'Unknown'}
                                        </span>
                                    </div>
                                    <div className="grid grid-cols-[100px_1fr] gap-2">
                                        <span className="text-gray-500">Folder</span>
                                        <span className="text-white break-all" title={selectedFile?.storedPath}>
                                            {selectedFile?.storedPath || 'Unknown'}
                                        </span>
                                    </div>
                                </div>

                                {/* Separation */}
                                <div className="h-px bg-white/10" />

                                {/* People */}
                                <div className="space-y-3">
                                    <h4 className="font-medium text-white flex items-center gap-2">
                                        <BrainCircuit className="h-4 w-4" /> People
                                    </h4>
                                    {selectedFile?.faceGroupIds && selectedFile.faceGroupIds.length > 0 ? (
                                        <div className="grid gap-2">
                                            {(selectedFile.faceGroupIds as any[]).map((person: any) => (
                                                <div key={person._id} className="flex items-center gap-3 bg-white/5 p-2 rounded-md hover:bg-white/10 transition-colors group/person">
                                                    {person.avatar ? (
                                                        <img src={person.avatar} className="h-8 w-8 rounded-full object-cover shrink-0" alt={person.name} />
                                                    ) : (
                                                        <div className="h-8 w-8 rounded-full bg-blue-500/20 flex items-center justify-center text-xs text-blue-400 font-bold border border-blue-500/30 shrink-0">
                                                            {person.name?.[0]}
                                                        </div>
                                                    )}

                                                    <div className="flex-1 min-w-0">
                                                        {editingGroupId === person._id ? (
                                                            <div className="flex items-center gap-2">
                                                                <Input
                                                                    value={editingName}
                                                                    onChange={(e) => setEditingName(e.target.value)}
                                                                    className="h-7 text-xs bg-black/50 border-white/20 text-white"
                                                                    autoFocus
                                                                    onKeyDown={(e) => {
                                                                        if (e.key === 'Enter') renameGroupMutation.mutate({ id: person._id, name: editingName });
                                                                        if (e.key === 'Escape') setEditingGroupId(null);
                                                                    }}
                                                                />
                                                                <Button size="icon" variant="ghost" className="h-6 w-6 text-green-400 hover:text-green-300 hover:bg-white/10"
                                                                    onClick={() => renameGroupMutation.mutate({ id: person._id, name: editingName })}
                                                                >
                                                                    <Check className="h-3 w-3" />
                                                                </Button>
                                                                <Button size="icon" variant="ghost" className="h-6 w-6 text-red-400 hover:text-red-300 hover:bg-white/10"
                                                                    onClick={() => setEditingGroupId(null)}
                                                                >
                                                                    <X className="h-3 w-3" />
                                                                </Button>
                                                            </div>
                                                        ) : (
                                                            <div className="flex items-center justify-between w-full">
                                                                <span
                                                                    className="font-medium truncate cursor-pointer hover:underline"
                                                                    onClick={() => {
                                                                        window.location.href = `/gallery?faceGroupId=${person._id}`;
                                                                    }}
                                                                >
                                                                    {person.name}
                                                                </span>
                                                                <Button
                                                                    size="icon"
                                                                    variant="ghost"
                                                                    className="h-6 w-6 opacity-0 group-hover/person:opacity-100 transition-opacity text-gray-400 hover:text-white"
                                                                    onClick={() => {
                                                                        setEditingGroupId(person._id);
                                                                        setEditingName(person.name);
                                                                    }}
                                                                >
                                                                    <Pencil className="h-3 w-3" />
                                                                </Button>
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    ) : (
                                        <p className="text-gray-500 text-xs italic">No faces detected</p>
                                    )}
                                </div>

                                {/* Separation */}
                                <div className="h-px bg-white/10" />

                                {/* Scenes */}
                                <div className="space-y-3">
                                    <h4 className="font-medium text-white flex items-center gap-2">
                                        <ImageIcon className="h-4 w-4" /> Scenes / Tags
                                    </h4>
                                    {selectedFile?.aiCategories && selectedFile.aiCategories.length > 0 ? (
                                        <div className="flex flex-wrap gap-2">
                                            {selectedFile.aiCategories.map((tag: string) => (
                                                <div key={tag} className="px-2 py-1 bg-white/5 rounded text-xs hover:bg-white/10 cursor-pointer"
                                                    onClick={() => {
                                                        window.location.href = `/gallery?scene=${encodeURIComponent(tag)}`;
                                                    }}
                                                >
                                                    {tag}
                                                </div>
                                            ))}
                                        </div>
                                    ) : (
                                        <p className="text-gray-500 text-xs italic">No scene tags</p>
                                    )}
                                </div>

                            </div>
                        </div>
                    )}

                </div>
            </DialogContent>
        </Dialog>
    )
}
