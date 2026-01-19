"use client"

import { useState, useEffect } from "react"
import { useSession } from "next-auth/react"
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { useSearchParams } from "next/navigation"
import { MediaLightbox } from "@/components/media-lightbox"
import { Filter, Star, Play, FileText, Image as ImageIcon, AlertTriangle, BrainCircuit, X, Loader2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { classifyImage } from "@/lib/ai-service"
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

export default function GalleryPage() {
    const { data: session } = useSession()
    const queryClient = useQueryClient()
    const searchParams = useSearchParams()

    // AI Analysis Helper
    const analyzeImage = async (id: string, url: string) => {
        try {
            const img = new Image();
            img.crossOrigin = "anonymous";
            img.src = url;
            await new Promise((resolve, reject) => {
                img.onload = resolve;
                img.onerror = reject;
            });

            const predictions = await classifyImage(img);
            if (predictions && predictions.length > 0) {
                const tags = predictions.slice(0, 3).map(p => p.className);
                const res = await fetch(`/api/media/${id}/tags?username=${session?.user?.username}`, {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ tags })
                });
                if (!res.ok) throw new Error("Failed to save tags");
                queryClient.invalidateQueries({ queryKey: ['media'] });
                return tags;
            }
            throw new Error("No predictions");
        } catch (e) {
            console.error(e);
            throw e;
        }
    }

    // State
    const [page, setPage] = useState(1)
    const [filterType, setFilterType] = useState("all")
    const [filterRating, setFilterRating] = useState("all")
    const [search, setSearch] = useState("")
    const [filterYear, setFilterYear] = useState<string>("all")
    const [filterMonth, setFilterMonth] = useState<string>("all")

    // Face Filter from URL
    const faceGroupId = searchParams.get('faceGroupId');
    const scene = searchParams.get('scene');

    const isFiltered = filterType !== "all" || filterRating !== "all" || search !== "" || filterYear !== "all" || filterMonth !== "all" || !!faceGroupId || !!scene;

    const clearFilters = () => {
        setFilterType("all");
        setFilterRating("all");
        setSearch("");
        setFilterYear("all");
        setFilterMonth("all");
        window.history.pushState(null, '', '/gallery');
    }

    // Custom Detail View State
    const [selectedMediaId, setSelectedMediaId] = useState<string | null>(null)

    // Drive Status Check
    const { data: driveStatus } = useQuery({
        queryKey: ['driveStatus', session?.user?.username],
        queryFn: async () => {
            if (!session?.user?.username) return { connected: true };
            const res = await fetch(`/api/user/drive-status?username=${session?.user?.username}`);
            return res.json();
        },
        enabled: !!session?.user?.username,
        refetchInterval: 10000
    });

    // Fetch Filters Data
    const { data: scenes } = useQuery({
        queryKey: ['scenes', session?.user?.username],
        queryFn: async () => {
            const res = await fetch(`/api/media/scenes?username=${session?.user?.username}`);
            return res.json();
        },
        enabled: !!session?.user?.username
    });

    const { data: faces } = useQuery({
        queryKey: ['faces-list', session?.user?.username],
        queryFn: async () => {
            const res = await fetch(`/api/media/faces?username=${session?.user?.username}&limit=100`);
            return res.json();
        },
        enabled: !!session?.user?.username
    });

    // Handle Deep Linking / URL params synching
    useEffect(() => {
        if (faceGroupId) {
            // If URL has it, Ensure we don't overwrite if local state is different? 
            // Actually, let's just use URL params as source of truth if we can, or sync on mount
            // For now, simple approach: URL params drive the query, but we want UI to reflect it.
            // The current code reads URL params directly `const faceGroupId = searchParams.get`. 
            // So we just need to add a way to SET the URL param from UI.
        }
    }, [faceGroupId, scene]);

    const updateFilter = (key: string, value: string) => {
        const params = new URLSearchParams(searchParams.toString());
        if (value && value !== 'all') {
            params.set(key, value);
        } else {
            params.delete(key);
        }
        window.history.pushState(null, '', `/gallery?${params.toString()}`);
        // Force re-render or refetch is handled by searchParams change? 
        // Next.js searchParams are reactive in client components? 
        // No, `searchParams` hook is reactive. 
        // But our `useQuery` depends on `faceGroupId` which comes from `searchParams.get`.
        // However, `setFilterType` is local state. We should probably unify this.
        // For this task, I will mix local state and URL params for the new filters to match existing pattern if possible, 
        // but existing pattern uses local state for Type/Rating and URL for Face/Scene.
        // I will use URL params for Face/Scene to allow deep linking as requested.
    }

    // Fetch Media
    const { data: mediaResponse, isLoading } = useQuery({
        queryKey: ['media', page, filterType, filterRating, search, filterYear, filterMonth, faceGroupId, scene, session?.user?.username],
        queryFn: async () => {
            if (!session?.user?.username) return { data: [], pagination: {} };

            const params = new URLSearchParams({
                username: session.user.username,
                page: page.toString(),
                limit: '18',
                type: filterType,
                rating: filterRating,
            })

            if (search) params.append('search', search);
            if (faceGroupId) params.append('faceGroupId', faceGroupId);
            if (scene) params.append('scene', scene);

            if (filterYear && filterYear !== 'all') params.append('year', filterYear);
            if (filterMonth && filterMonth !== 'all') params.append('month', filterMonth);

            const res = await fetch(`/api/media?${params.toString()}`)
            return res.json()
        },
        enabled: !!session?.user?.username,
        placeholderData: (previousData: any) => previousData
    })

    const files = mediaResponse?.data || [];
    const pagination = mediaResponse?.pagination || {};

    const selectedFile = files.find((f: any) => f._id === selectedMediaId);


    return (
        <div className="space-y-6">
            {/* Drive Connection Alert */}
            {driveStatus && !driveStatus.connected && (
                <div className="bg-destructive/15 text-destructive border border-destructive/20 p-4 rounded-md flex items-center gap-3 animate-pulse">
                    <AlertTriangle className="h-5 w-5" />
                    <span className="font-semibold">Hard drive connection lost! Re-check target folder location for backup</span>
                </div>
            )}

            <div className="flex flex-col gap-4">
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                    <div className="flex items-center gap-4 w-full md:w-auto">
                        <h1 className="text-3xl font-bold tracking-tight">Gallery</h1>
                        <div className="relative w-full md:w-[300px]">
                            <Input
                                placeholder="Search files..."
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                className="h-9"
                            />
                        </div>
                    </div>

                    {/* Filters */}
                    <div className="flex flex-wrap gap-2 w-full md:w-auto items-center">

                        {/* Year/Month Dropdowns */}
                        <Select value={filterYear} onValueChange={(v) => { setFilterYear(v); setPage(1); }}>
                            <SelectTrigger className="w-[90px] h-9">
                                <SelectValue placeholder="Year" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">Year</SelectItem>
                                {Array.from({ length: 10 }, (_, i) => new Date().getFullYear() - i).map(year => (
                                    <SelectItem key={year} value={year.toString()}>{year}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>

                        <Select value={filterMonth} onValueChange={(v) => { setFilterMonth(v); setPage(1); }} disabled={filterYear === 'all'}>
                            <SelectTrigger className="w-[90px] h-9">
                                <SelectValue placeholder="Month" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">Month</SelectItem>
                                {["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].map((m, i) => (
                                    <SelectItem key={m} value={(i + 1).toString()}>{m}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>


                        <Select value={filterType} onValueChange={(v) => { setFilterType(v); setPage(1); }}>
                            <SelectTrigger className="w-[90px] h-9">
                                <SelectValue placeholder="Type" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">All Types</SelectItem>
                                <SelectItem value="image">Images</SelectItem>
                                <SelectItem value="video">Videos</SelectItem>
                                <SelectItem value="document">Documents</SelectItem>
                            </SelectContent>
                        </Select>

                        <Select value={filterRating} onValueChange={(v) => { setFilterRating(v); setPage(1); }}>
                            <SelectTrigger className="w-[100px] text-xs">
                                <SelectValue placeholder="Rating" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">Any Rating</SelectItem>
                                <SelectItem value="5">5 Stars</SelectItem>
                                <SelectItem value="4">4 Stars</SelectItem>
                                <SelectItem value="3">3 Stars</SelectItem>
                                <SelectItem value="2">2 Stars</SelectItem>
                                <SelectItem value="1">1 Star</SelectItem>
                                <SelectItem value="0">Unrated</SelectItem>
                            </SelectContent>
                        </Select>

                        {/* Face Group Filter */}
                        <Select value={faceGroupId || 'all'} onValueChange={(v) => { updateFilter('faceGroupId', v); setPage(1); }}>
                            <SelectTrigger className="w-[110px] h-9">
                                <SelectValue placeholder="People" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">All People</SelectItem>
                                {faces?.items?.map((face: any) => (
                                    <SelectItem key={face._id} value={face._id}>
                                        {face.name || `Person ${face._id.substring(0, 6)}`}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>

                        {/* Scene Filter */}
                        <Select value={scene || 'all'} onValueChange={(v) => { updateFilter('scene', v); setPage(1); }}>
                            <SelectTrigger className="w-[110px] h-9">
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

                        {isFiltered && (
                            <Button variant="ghost" size="icon" onClick={clearFilters} className="h-9 w-9 text-muted-foreground hover:text-foreground" title="Clear Filters">
                                <X className="h-4 w-4" />
                            </Button>
                        )}
                    </div>
                </div>

                {/* Grid */}
                {isLoading ? (
                    <div className="flex flex-col items-center justify-center py-20 h-[50vh]">
                        <Loader2 className="h-10 w-10 animate-spin text-primary" />
                        <p className="mt-4 text-sm text-muted-foreground animate-pulse">Loading gallery...</p>
                    </div>
                ) : (
                    <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
                        {files.map((file: any) => {
                            return (
                                <div key={file._id} className="group relative aspect-square bg-muted rounded-md overflow-hidden border">
                                    {/* Thumbnail */}
                                    <div className="w-full h-full flex items-center justify-center bg-muted relative">
                                        {/* Fallback Icon for invalid images/videos */}
                                        <div className="absolute inset-0 flex flex-col items-center justify-center p-2 text-center text-muted-foreground -z-10">
                                            {file.fileType === 'video' ? <Play className="h-10 w-10 opacity-50" /> :
                                                file.fileType === 'document' ? <FileText className="h-10 w-10 opacity-50" /> :
                                                    <ImageIcon className="h-10 w-10 opacity-50" />}
                                        </div>

                                        {/* content */}
                                        {file.fileType === 'video' ? (
                                            <video
                                                src={`/api/media/${file._id}/file?username=${session?.user?.username}`}
                                                className="w-full h-full object-cover relative z-10"
                                                muted
                                                preload="metadata"
                                                onMouseOver={(e) => e.currentTarget.play()}
                                                onMouseOut={(e) => {
                                                    e.currentTarget.pause();
                                                    e.currentTarget.currentTime = 0;
                                                }}
                                            />
                                        ) : file.fileType === 'document' ? (
                                            <div className="flex flex-col items-center justify-center w-full h-full p-2 bg-secondary/20 relative z-10">
                                                <FileText className="h-12 w-12 text-muted-foreground mb-2" />
                                                <p className="text-xs text-center font-medium line-clamp-3 break-all text-muted-foreground">{file.originalName}</p>
                                            </div>
                                        ) : (
                                            <img
                                                src={`/api/media/${file._id}/thumbnail?username=${session?.user?.username}&v=3`}
                                                alt={file.originalName}
                                                className="w-full h-full object-cover transition-transform group-hover:scale-105 relative z-10"
                                                loading="lazy"
                                                onError={(e) => {
                                                    // On error (e.g. 404 no thumb), hide image so fallback icon shows
                                                    e.currentTarget.style.display = 'none';
                                                }}
                                            />
                                        )}
                                    </div>


                                    {/* File Type Icon Overlay */}
                                    <div className="absolute bottom-1 right-1 bg-black/60 rounded px-1.5 py-0.5 z-20 pointer-events-none flex items-center justify-center backdrop-blur-sm">
                                        {file.fileType === 'video' ? (
                                            <Play className="h-3 w-3 text-white fill-white" />
                                        ) : file.fileType === 'document' ? (
                                            <FileText className="h-3 w-3 text-white" />
                                        ) : (
                                            <ImageIcon className="h-3 w-3 text-white" />
                                        )}
                                    </div>

                                    {/* Overlay Info */}
                                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col justify-end p-2 relative z-20 pointer-events-none">
                                        <div className="text-xs text-white truncate font-medium">{file.originalName}</div>
                                        <div className="flex justify-between items-center mt-1 pointer-events-auto">
                                            <div className="flex items-center text-yellow-400">
                                                <Star className={`h-3 w-3 ${file.rating > 0 ? 'fill-current' : ''}`} />
                                                <span className="ml-1 text-[10px] text-white">{file.rating}</span>
                                            </div>
                                            <div className="flex gap-1">
                                                {/* AI Analyse Button (Only images) */}
                                                {file.fileType === 'image' && (
                                                    <Button size="icon" variant="ghost" className="h-6 w-6 text-white hover:text-green-400 hover:bg-white/20"
                                                        title="Analyze with AI"
                                                        onClick={async (e) => {
                                                            e.stopPropagation();
                                                            toast.promise(analyzeImage(file._id,
                                                                `/api/media/${file._id}/file?username=${session?.user?.username}`
                                                            ), {
                                                                loading: 'Analyzing...',
                                                                success: 'Tags added!',
                                                                error: 'Failed'
                                                            })
                                                        }}
                                                    >
                                                        <BrainCircuit className="h-3 w-3" />
                                                    </Button>
                                                )}
                                            </div>
                                        </div>
                                        {/* Tags Display */}
                                        {file.aiCategories?.length > 0 && (
                                            <div className="mt-1 flex flex-wrap gap-1">
                                                {file.aiCategories.slice(0, 2).map((tag: string) => (
                                                    <span key={tag} className="text-[9px] px-1 bg-black/50 text-white rounded">{tag}</span>
                                                ))}
                                            </div>
                                        )}
                                    </div>

                                    {/* Click to Open */}
                                    <div
                                        className="absolute inset-0 cursor-pointer z-30"
                                        onClick={() => {
                                            setSelectedMediaId(file._id);
                                        }}
                                    />
                                </div>
                            )
                        })}
                    </div>
                )}

                {!isLoading && files.length === 0 && (
                    <div className="text-center py-20 text-muted-foreground">
                        No media found. Try changing filters or backup some files!
                    </div>
                )}

                {/* Pagination Controls */}
                {pagination.totalPages > 1 && (
                    <div className="flex justify-center gap-2 mt-8">
                        <Button
                            variant="outline"
                            disabled={page <= 1}
                            onClick={() => setPage(p => p - 1)}
                        >
                            Previous
                        </Button>
                        <span className="flex items-center px-4 text-sm">
                            Page {page} of {pagination.totalPages}
                        </span>
                        <Button
                            variant="outline"
                            disabled={page >= pagination.totalPages}
                            onClick={() => setPage(p => p + 1)}
                        >
                            Next
                        </Button>
                    </div>
                )}

                {/* Custom Detail Dialog */}
                <MediaLightbox
                    files={files}
                    selectedMediaId={selectedMediaId}
                    onClose={() => setSelectedMediaId(null)}
                    onSelectedMediaIdChange={setSelectedMediaId}
                />
            </div>
        </div>
    )
}
