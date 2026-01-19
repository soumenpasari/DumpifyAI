"use client"

import { useState, useEffect } from "react"
import { useSession } from "next-auth/react"
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { BrainCircuit, Users, User, Loader2, Pencil } from "lucide-react"
import { useRouter } from "next/navigation"

import { Button } from "@/components/ui/button"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Input } from "@/components/ui/input"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"

export default function AIFeaturesPage() {
    const { data: session } = useSession()
    const router = useRouter()
    const queryClient = useQueryClient()

    // Rename State
    const [renameGroup, setRenameGroup] = useState<{ id: string, name: string } | null>(null)
    const [newName, setNewName] = useState("")
    const [faceSearch, setFaceSearch] = useState("")
    const [page, setPage] = useState(1)
    const [debouncedSearch, setDebouncedSearch] = useState("")
    const [isResetDialogOpen, setIsResetDialogOpen] = useState(false)
    const [sceneSearch, setSceneSearch] = useState("")
    const [debouncedSceneSearch, setDebouncedSceneSearch] = useState("")

    // Debounce Search
    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedSearch(faceSearch);
            setPage(1); // Reset page on search
        }, 500);
        return () => clearTimeout(timer);
    }, [faceSearch]);

    // Debounce Scene Search
    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedSceneSearch(sceneSearch);
        }, 500);
        return () => clearTimeout(timer);
    }, [sceneSearch]);

    // Query Face Groups
    // Query Face Groups
    const { data: faceData, isLoading } = useQuery({
        queryKey: ['face-groups', session?.user?.username, page, debouncedSearch],
        queryFn: async () => {
            if (!session?.user?.username) return { items: [], pagination: { total: 0, page: 1, limit: 18, totalPages: 0 } };
            const res = await fetch(`/api/media/faces?username=${session.user.username}&page=${page}&limit=18&search=${encodeURIComponent(debouncedSearch)}`);
            return res.json();
        },
        enabled: !!session?.user?.username,
        placeholderData: (previousData) => previousData // Keep previous data while fetching
    })

    const faceGroups = faceData?.items || [];
    const pagination = faceData?.pagination || { page: 1, totalPages: 1 };

    // Rename Mutation
    const renameMutation = useMutation({
        mutationFn: async () => {
            if (!renameGroup || !newName) return;
            const res = await fetch(`/api/media/faces/${renameGroup.id}?username=${session?.user?.username}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ newName })
            });
            if (!res.ok) throw new Error("Failed to rename");
            return res.json();
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['face-groups'] });
            setRenameGroup(null);
            setNewName("");

            // Also invalidate media since we updated files
            queryClient.invalidateQueries({ queryKey: ['media'] });
        }
    })

    // Query Scenes
    const { data: scenes, isLoading: isLoadingScenes } = useQuery({
        queryKey: ['scenes', session?.user?.username],
        queryFn: async () => {
            if (!session?.user?.username) return [];
            const res = await fetch(`/api/media/scenes?username=${session.user.username}`);
            return res.json();
        },
        enabled: !!session?.user?.username
    })

    const filteredScenes = scenes?.filter((scene: any) =>
        scene._id.toLowerCase().includes(debouncedSceneSearch.toLowerCase())
    );

    // Mock Scan Mutation (Faces)
    const scanMutation = useMutation({
        mutationFn: async () => {
            const res = await fetch(`/api/media/faces/scan?username=${session?.user?.username}`, {
                method: 'POST'
            });
            return res.json();
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['face-groups'] });
        }
    })



    // Reset Data Mutation
    const resetMutation = useMutation({
        mutationFn: async () => {
            const res = await fetch(`/api/media/faces/all?username=${session?.user?.username}`, {
                method: 'DELETE'
            });
            return res.json();
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['faceGroups'] });
        }
    })

    return (
        <div className="space-y-6">
            <div className="flex justify-between items-center">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight">AI Features</h1>
                    <p className="text-muted-foreground">Discover people and objects in your library.</p>
                </div>
                <div className="flex gap-2">
                    <Button onClick={() => scanMutation.mutate()} disabled={scanMutation.isPending}>
                        {scanMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        {scanMutation.isPending ? "Scanning Gallery..." : "Scan Gallery"}
                    </Button>
                    <Button onClick={() => setIsResetDialogOpen(true)} disabled={resetMutation.isPending} variant="destructive">
                        {resetMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        {resetMutation.isPending ? "Resetting..." : "Reset Data"}
                    </Button>
                </div>
            </div>

            {/* Accordion Section */}
            <Accordion type="single" collapsible className="w-full space-y-4">

                {/* People Item */}
                <AccordionItem value="people" className="border rounded-lg px-4 bg-card">
                    <AccordionTrigger className="hover:no-underline">
                        <div className="flex items-center gap-2 text-lg font-semibold">
                            <Users className="h-5 w-5" />
                            People
                            <span className="text-sm font-normal text-muted-foreground ml-2">
                                ({pagination.total || 0} groups)
                            </span>
                        </div>
                    </AccordionTrigger>
                    <AccordionContent className="pt-4">
                        <div className="mb-4 max-w-sm">
                            <Input
                                placeholder="Search people..."
                                value={faceSearch}
                                onChange={(e) => setFaceSearch(e.target.value)}
                            />
                        </div>

                        {isLoading ? (
                            <div className="flex items-center justify-center py-8">
                                <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                            </div>
                        ) : faceGroups?.length === 0 ? (
                            <div className="text-center py-10 text-muted-foreground">
                                {debouncedSearch ? "No people found matching your search." : "No faces detected yet. Try scanning your library!"}
                            </div>
                        ) : (
                            <>
                                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
                                    {faceGroups.map((group: any) => (
                                        <div
                                            key={group._id}
                                            className="group relative flex flex-col items-center gap-2 p-4 rounded-lg border bg-card hover:bg-accent/50 cursor-pointer transition-colors"
                                            onClick={() => router.push(`/gallery?faceGroupId=${group._id}`)}
                                        >
                                            {/* Edit Button - Visible on Hover */}
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                className="absolute top-2 right-2 h-6 w-6 opacity-0 group-hover:opacity-100 transition-opacity z-10"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    setRenameGroup({ id: group._id, name: group.name });
                                                    setNewName(group.name);
                                                }}
                                                title="Rename Person"
                                            >
                                                <Pencil className="h-3 w-3" />
                                            </Button>

                                            <div className="relative h-24 w-24 rounded-full overflow-hidden border-2 border-primary/20 group-hover:border-primary transition-colors">
                                                {group.thumbnail ? (
                                                    <Avatar className="h-full w-full">
                                                        <AvatarImage
                                                            src={group.avatar ? group.avatar : `/api/media/${group.thumbnail}/thumbnail?username=${session?.user?.username}`}
                                                            alt="Face"
                                                            className="object-cover"
                                                        />
                                                        <AvatarFallback>
                                                            <User className="h-10 w-10 text-muted-foreground" />
                                                        </AvatarFallback>
                                                    </Avatar>
                                                ) : (
                                                    <div className="h-full w-full bg-muted flex items-center justify-center">
                                                        <User className="h-10 w-10 text-muted-foreground" />
                                                    </div>
                                                )}
                                            </div>
                                            <div className="text-center">
                                                <div className="font-semibold truncate w-full max-w-[120px]">{group.name || "Unknown Person"}</div>
                                                <div className="text-xs text-muted-foreground">{group.count} photos</div>
                                            </div>
                                        </div>
                                    ))}
                                </div>

                                {/* Pagination Controls */}
                                {pagination.totalPages > 1 && (
                                    <div className="flex justify-center items-center gap-4 mt-8">
                                        <Button
                                            variant="outline"
                                            onClick={() => setPage(p => Math.max(1, p - 1))}
                                            disabled={page === 1}
                                        >
                                            Previous
                                        </Button>
                                        <span className="text-sm text-muted-foreground">
                                            Page {pagination.page} of {pagination.totalPages}
                                        </span>
                                        <Button
                                            variant="outline"
                                            onClick={() => setPage(p => Math.min(pagination.totalPages, p + 1))}
                                            disabled={page >= pagination.totalPages}
                                        >
                                            Next
                                        </Button>
                                    </div>
                                )}
                            </>
                        )}
                    </AccordionContent>
                </AccordionItem>

                {/* Scenes Item */}
                <AccordionItem value="scenes" className="border rounded-lg px-4 bg-card">
                    <AccordionTrigger className="hover:no-underline">
                        <div className="flex items-center gap-2 text-lg font-semibold">
                            <BrainCircuit className="h-5 w-5" />
                            Scenes & Objects
                            <span className="text-sm font-normal text-muted-foreground ml-2">
                                ({scenes?.length || 0} categories)
                            </span>
                        </div>
                    </AccordionTrigger>
                    <AccordionContent className="pt-4">
                        <div className="mb-4 max-w-sm">
                            <Input
                                placeholder="Search scenes & objects..."
                                value={sceneSearch}
                                onChange={(e) => setSceneSearch(e.target.value)}
                            />
                        </div>
                        {isLoadingScenes ? (
                            <div className="flex items-center justify-center py-8">
                                <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                            </div>
                        ) : filteredScenes?.length === 0 ? (
                            <div className="text-center py-10 text-muted-foreground">
                                {debouncedSceneSearch ? "No scenes found matching your search." : "No scenes detected yet. Try scanning your library!"}
                            </div>
                        ) : (
                            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
                                {filteredScenes?.map((scene: any) => (
                                    <div
                                        key={scene._id}
                                        className="group relative flex flex-col items-center gap-2 p-4 rounded-lg border bg-card hover:bg-accent/50 cursor-pointer transition-colors"
                                        onClick={() => router.push(`/gallery?scene=${scene._id}`)}
                                    >
                                        <div className="relative h-24 w-24 rounded-lg overflow-hidden border-2 border-primary/20 group-hover:border-primary transition-colors">
                                            {scene.thumbnail ? (
                                                <img
                                                    src={`/api/media/${scene.thumbnail}/thumbnail?username=${session?.user?.username}`}
                                                    alt={scene._id}
                                                    className="h-full w-full object-cover"
                                                />
                                            ) : (
                                                <div className="h-full w-full bg-muted flex items-center justify-center">
                                                    <BrainCircuit className="h-10 w-10 text-muted-foreground" />
                                                </div>
                                            )}
                                        </div>
                                        <div className="text-center">
                                            <div className="font-semibold truncate w-full max-w-[120px]">{scene._id}</div>
                                            <div className="text-xs text-muted-foreground">{scene.count} files</div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </AccordionContent>
                </AccordionItem>
            </Accordion>

            {/* Rename Dialog */}
            <Dialog open={!!renameGroup} onOpenChange={(open) => !open && setRenameGroup(null)}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Rename Person</DialogTitle>
                    </DialogHeader>
                    <div className="py-4">
                        <Input
                            value={newName}
                            onChange={(e) => setNewName(e.target.value)}
                            placeholder="Enter new name..."
                        />
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setRenameGroup(null)}>Cancel</Button>
                        <Button onClick={() => renameMutation.mutate()}>Save</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Reset Data Dialog */}
            <Dialog open={isResetDialogOpen} onOpenChange={setIsResetDialogOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Reset AI Data</DialogTitle>
                    </DialogHeader>
                    <div className="py-4 text-muted-foreground">
                        Are you sure you want to delete all face groups? This cannot be undone.
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsResetDialogOpen(false)}>Cancel</Button>
                        <Button variant="destructive" onClick={() => {
                            resetMutation.mutate();
                            setIsResetDialogOpen(false);
                        }}>Delete All</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    )
}
