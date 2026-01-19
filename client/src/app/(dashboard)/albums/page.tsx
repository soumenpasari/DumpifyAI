"use client"

import { useState } from "react"
import { useSession } from "next-auth/react"
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { Plus, Folder, Image as ImageIcon, Video, FileText, ArrowRight, Trash2, RotateCcw } from "lucide-react"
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
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent } from "@/components/ui/card"
import toast from "react-hot-toast"

interface Album {
    _id: string;
    name: string;
    description?: string;
    coverMediaId?: string;
    coverType?: 'image' | 'video';
    stats: {
        images: number;
        videos: number;
        documents: number;
        total: number;
    };
    createdAt: string;
}

export default function AlbumsPage() {
    const { data: session } = useSession()
    const queryClient = useQueryClient()
    const router = useRouter()
    const [isCreateOpen, setIsCreateOpen] = useState(false)
    const [newAlbumName, setNewAlbumName] = useState("")

    const [albumToDelete, setAlbumToDelete] = useState<string | null>(null)

    // Fetch Albums
    const { data: albums, isLoading } = useQuery({
        queryKey: ['albums', session?.user?.username],
        queryFn: async () => {
            if (!session?.user?.username) return []
            const res = await fetch(`/api/albums?username=${session.user.username}`)
            if (!res.ok) throw new Error("Failed to fetch albums")
            return res.json() as Promise<Album[]>
        },
        enabled: !!session?.user?.username
    })

    // Delete Album Mutation
    const deleteMutation = useMutation({
        mutationFn: async (albumId: string) => {
            const res = await fetch(`/api/albums/${albumId}?username=${session?.user?.username}`, {
                method: "DELETE"
            })
            if (!res.ok) throw new Error("Failed to delete album")
            return res.json()
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['albums'] })
            setAlbumToDelete(null)
            toast.success("Album deleted")
        },
        onError: () => toast.error("Failed to delete album")
    })

    // Create Album Mutation
    const createMutation = useMutation({
        mutationFn: async (name: string) => {
            const res = await fetch("/api/albums", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    username: session?.user?.username,
                    name
                })
            })
            if (!res.ok) throw new Error("Failed to create album")
            return res.json()
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['albums'] })
            setIsCreateOpen(false)
            setNewAlbumName("")
            toast.success("Album created")
        },
        onError: () => toast.error("Failed to create album")
    })

    const handleCreate = () => {
        if (!newAlbumName.trim()) return;
        createMutation.mutate(newAlbumName)
    }

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight">Albums</h1>
                    <p className="text-muted-foreground">Organize your memories into collections.</p>
                </div>
                <Button onClick={() => setIsCreateOpen(true)} className="gap-2">
                    <Plus className="h-4 w-4" /> Create Album
                </Button>
            </div>

            {isLoading ? (
                <div>Loading albums...</div>
            ) : albums?.length === 0 ? (
                <div className="flex flex-col items-center justify-center p-20 border rounded-lg border-dashed text-muted-foreground">
                    <Folder className="h-16 w-16 mb-4 opacity-50" />
                    <p className="text-lg">No albums yet</p>
                    <Button variant="link" onClick={() => setIsCreateOpen(true)}>Create your first album</Button>
                </div>
            ) : (
                <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-5">
                    {albums?.map((album) => (
                        <Card
                            key={album._id}
                            className="group overflow-hidden flex flex-col h-full border-0 shadow-md bg-card/50 hover:bg-card transition-colors relative cursor-pointer"
                            onClick={() => router.push(`/albums/${album._id}`)}
                        >
                            {/* Delete & Refresh Buttons (Hover) */}
                            <div className="absolute top-2 right-2 z-20 flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                <Button
                                    variant="secondary"
                                    size="icon"
                                    className="h-8 w-8 rounded-full shadow-lg"
                                    onClick={async (e) => {
                                        e.stopPropagation()
                                        try {
                                            const res = await fetch(`/api/albums/${album._id}/refresh-cover`, {
                                                method: "POST",
                                                headers: { "Content-Type": "application/json" },
                                                body: JSON.stringify({ username: session?.user?.username })
                                            })
                                            if (!res.ok) throw new Error("Failed to refresh")
                                            queryClient.invalidateQueries({ queryKey: ['albums'] })
                                            toast.success("Album cover updated")
                                        } catch (err) {
                                            toast.error("Failed to refresh cover")
                                        }
                                    }}
                                    title="Refresh album cover"
                                >
                                    <RotateCcw className="h-4 w-4" />
                                </Button>
                                <Button
                                    variant="destructive"
                                    size="icon"
                                    className="h-8 w-8 rounded-full shadow-lg"
                                    onClick={(e) => {
                                        e.stopPropagation()
                                        setAlbumToDelete(album._id)
                                    }}
                                    title="Delete album"
                                >
                                    <Trash2 className="h-4 w-4" />
                                </Button>
                            </div>

                            {/* Cover Image Area */}
                            <div className="aspect-[4/3] bg-muted/50 relative overflow-hidden rounded-t-lg">
                                {album.coverMediaId ? (
                                    album.coverType === 'video' ? (
                                        <video
                                            src={`/api/media/${album.coverMediaId}/file?username=${session?.user?.username}`}
                                            className="w-full h-full object-cover transition-transform group-hover:scale-105"
                                            muted
                                            preload="metadata"
                                            onMouseOver={(e) => e.currentTarget.play()}
                                            onMouseOut={(e) => {
                                                e.currentTarget.pause();
                                                e.currentTarget.currentTime = 0;
                                            }}
                                        />
                                    ) : (
                                        <img
                                            src={`/api/media/${album.coverMediaId}/thumbnail?username=${session?.user?.username}`}
                                            alt={album.name}
                                            className="w-full h-full object-cover transition-transform group-hover:scale-105"
                                            loading="lazy"
                                        />
                                    )
                                ) : null}

                                {/* Fallback / Placeholder */}
                                <div className={`absolute inset-0 flex items-center justify-center bg-secondary/30 ${album.coverMediaId ? 'hidden' : ''}`}>
                                    <Folder className="h-12 w-12 text-muted-foreground/50" />
                                </div>

                                {/* Overlay Gradient */}
                                <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent opacity-60" />

                                <div className="absolute bottom-3 left-3 text-white">
                                    <h3 className="font-bold text-lg leading-tight line-clamp-1">{album.name}</h3>
                                    <div className="text-xs opacity-90">{new Date(album.createdAt).getFullYear()}</div>
                                </div>
                            </div>

                            <CardContent className="p-4 flex flex-col gap-4 flex-1">
                                <div className="flex justify-between items-center text-sm text-muted-foreground">
                                    <span className="flex items-center gap-1"><ImageIcon className="h-3 w-3" /> {album.stats.images}</span>
                                    <span className="flex items-center gap-1"><Video className="h-3 w-3" /> {album.stats.videos}</span>
                                    <span className="flex items-center gap-1"><FileText className="h-3 w-3" /> {album.stats.documents}</span>
                                </div>


                            </CardContent>
                        </Card>
                    ))
                    }
                </div >
            )}

            {/* Create Dialog */}
            <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Create New Album</DialogTitle>
                        <DialogDescription>
                            Enter a name for your new album.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-4 py-4">
                        <div className="grid gap-2">
                            <Label htmlFor="name">Album Name</Label>
                            <Input
                                id="name"
                                value={newAlbumName}
                                onChange={(e) => setNewAlbumName(e.target.value)}
                                placeholder="Summer Vacation 2024"
                                autoFocus
                            />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsCreateOpen(false)}>Cancel</Button>
                        <Button onClick={handleCreate} disabled={createMutation.isPending || !newAlbumName.trim()}>
                            {createMutation.isPending ? "Creating..." : "Create Album"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
            {/* Delete Confirmation Dialog */}
            <Dialog open={!!albumToDelete} onOpenChange={(open) => !open && setAlbumToDelete(null)}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Delete Album</DialogTitle>
                        <DialogDescription>
                            Are you sure you want to delete this album? The files inside will NOT be deleted, only the album container.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setAlbumToDelete(null)}>Cancel</Button>
                        <Button
                            variant="destructive"
                            onClick={() => {
                                if (albumToDelete) deleteMutation.mutate(albumToDelete)
                            }}
                            disabled={deleteMutation.isPending}
                        >
                            {deleteMutation.isPending ? "Deleting..." : "Delete"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

        </div >
    )
}
