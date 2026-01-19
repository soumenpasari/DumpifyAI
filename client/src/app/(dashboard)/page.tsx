"use client"

import { useState } from "react"
import { useSession } from "next-auth/react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { MediaLightbox } from "@/components/media-lightbox"
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend, PieChart, Pie, Cell, LineChart, Line, AreaChart, Area, CartesianGrid, ScatterChart, Scatter, ZAxis } from "recharts"
import { Film, Image as ImageIcon, FileText, Star, Clock, Play } from "lucide-react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import Link from "next/link"
import { Button } from "@/components/ui/button"

import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"

// Helper to format bytes
function formatBytes(bytes: number, decimals = 2) {
    if (!+bytes) return '0 Bytes'
    const k = 1024
    const dm = decimals < 0 ? 0 : decimals
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB']
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`
}

export default function DashboardPage() {
    const { data: session } = useSession()
    const queryClient = useQueryClient()
    const [selectedMediaId, setSelectedMediaId] = useState<string | null>(null)
    const [viewSource, setViewSource] = useState<'recent' | 'best' | 'worst' | null>(null)

    // Filter States
    const [distRange, setDistRange] = useState("lifetime")
    const [historyRange, setHistoryRange] = useState("30")
    const [ratingsRange, setRatingsRange] = useState("30")


    // 1. Stats Query
    const { data: stats, isLoading: statsLoading } = useQuery({
        queryKey: ['dashboard-stats', session?.user?.username],
        queryFn: async () => {
            if (!session?.user?.username) return null;
            const res = await fetch(`http://localhost:5000/api/dashboard/stats?username=${session.user.username}`)
            return res.json()
        },
        enabled: !!session?.user?.username
    })

    // 2. Charts Queries
    const { data: distData, isLoading: distLoading } = useQuery({
        queryKey: ['dashboard-dist', session?.user?.username, distRange],
        queryFn: async () => {
            if (!session?.user?.username) return [];
            const res = await fetch(`http://localhost:5000/api/dashboard/charts/distribution?username=${session.user.username}&range=${distRange}`)
            return res.json()
        },
        enabled: !!session?.user?.username
    })

    const { data: historyData, isLoading: historyLoading } = useQuery({
        queryKey: ['dashboard-history', session?.user?.username, historyRange],
        queryFn: async () => {
            if (!session?.user?.username) return [];
            const res = await fetch(`http://localhost:5000/api/dashboard/charts/history?username=${session.user.username}&range=${historyRange}`)
            return res.json()
        },
        enabled: !!session?.user?.username
    })

    const { data: ratingsData, isLoading: ratingsLoading } = useQuery({
        queryKey: ['dashboard-ratings', session?.user?.username, ratingsRange],
        queryFn: async () => {
            if (!session?.user?.username) return [];
            const res = await fetch(`http://localhost:5000/api/dashboard/charts/ratings?username=${session.user.username}&range=${ratingsRange}`)
            return res.json()
        },
        enabled: !!session?.user?.username
    })

    // 3. Recent Query
    const { data: recent, isLoading: recentLoading } = useQuery({
        queryKey: ['dashboard-recent', session?.user?.username],
        queryFn: async () => {
            if (!session?.user?.username) return [];
            const res = await fetch(`http://localhost:5000/api/dashboard/recent?username=${session.user.username}`)
            return res.json()
        },
        enabled: !!session?.user?.username
    })

    // 4. Top Rated Query (Actually Best & Worst)
    const { data: topRated, isLoading: topLoading } = useQuery({
        queryKey: ['dashboard-top', session?.user?.username],
        queryFn: async () => {
            if (!session?.user?.username) return null;
            const res = await fetch(`http://localhost:5000/api/dashboard/top-rated?username=${session.user.username}`)
            return res.json()
        },
        enabled: !!session?.user?.username
    })

    // Derived State for Lightbox
    const lightboxFiles =
        viewSource === 'recent' ? (recent || []) :
            viewSource === 'best' ? (topRated?.best || []) :
                viewSource === 'worst' ? (topRated?.worst || []) :
                    [];

    const filterOptions = [
        { value: "lifetime", label: "Lifetime" },
        { value: "30", label: "Last 30 Days" },
        { value: "60", label: "Last 60 Days" },
        { value: "90", label: "Last 90 Days" },
        { value: "180", label: "Last 180 Days" },
        { value: "360", label: "Last 360 Days" },
    ]

    return (
        <div className="space-y-6">
            <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>

            {/* Stats Cards */}
            <div className="grid gap-4 md:grid-cols-3">
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Total Images</CardTitle>
                        <ImageIcon className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                        {statsLoading ? <Skeleton className="h-4 w-20" /> : (
                            <>
                                <div className="text-2xl font-bold">{stats?.image?.count || 0}</div>
                                <p className="text-xs text-muted-foreground">{formatBytes(stats?.image?.size || 0)}</p>
                            </>
                        )}
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Total Videos</CardTitle>
                        <Film className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                        {statsLoading ? <Skeleton className="h-4 w-20" /> : (
                            <>
                                <div className="text-2xl font-bold">{stats?.video?.count || 0}</div>
                                <p className="text-xs text-muted-foreground">{formatBytes(stats?.video?.size || 0)}</p>
                            </>
                        )}
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Documents</CardTitle>
                        <FileText className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                        {statsLoading ? <Skeleton className="h-4 w-20" /> : (
                            <>
                                <div className="text-2xl font-bold">{stats?.document?.count || 0}</div>
                                <p className="text-xs text-muted-foreground">{formatBytes(stats?.document?.size || 0)}</p>
                            </>
                        )}
                    </CardContent>
                </Card>
            </div>

            {/* Charts Section */}
            <div className="grid gap-4 grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
                {/* 1. File Distribution (Donut) */}
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <div className="flex flex-col space-y-1.5">
                            <CardTitle>File Types</CardTitle>
                            <CardDescription>Share by type.</CardDescription>
                        </div>
                        <Select value={distRange} onValueChange={setDistRange}>
                            <SelectTrigger className="w-[110px] h-8 text-xs">
                                <SelectValue placeholder="Range" />
                            </SelectTrigger>
                            <SelectContent>
                                {filterOptions.map(opt => <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>)}
                            </SelectContent>
                        </Select>
                    </CardHeader>
                    <CardContent className="h-[250px] w-full">
                        {distLoading ? <Skeleton className="h-full w-full" /> : (
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie
                                        data={distData}
                                        cx="50%"
                                        cy="50%"
                                        innerRadius={60}
                                        outerRadius={80}
                                        paddingAngle={5}
                                        dataKey="value"
                                    >
                                        {distData?.map((entry: any, index: number) => (
                                            <Cell key={`cell-${index}`} fill={entry.type === 'image' ? 'var(--color-chart-1)' : entry.type === 'video' ? 'var(--color-chart-2)' : 'var(--color-chart-3)'} />
                                        ))}
                                    </Pie>
                                    <Tooltip
                                        contentStyle={{ backgroundColor: 'rgba(23, 23, 23, 0.9)', borderColor: 'rgba(255,255,255,0.1)', color: '#fff', borderRadius: '6px' }}
                                        itemStyle={{ color: '#fff' }}
                                    />
                                    <Legend />
                                </PieChart>
                            </ResponsiveContainer>
                        )}
                    </CardContent>
                </Card>

                {/* 2. Backup History (Spline) */}
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <div className="flex flex-col space-y-1.5">
                            <CardTitle>History</CardTitle>
                            <CardDescription>Upload activity.</CardDescription>
                        </div>
                        <Select value={historyRange} onValueChange={setHistoryRange}>
                            <SelectTrigger className="w-[110px] h-8 text-xs">
                                <SelectValue placeholder="Range" />
                            </SelectTrigger>
                            <SelectContent>
                                {filterOptions.map(opt => <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>)}
                            </SelectContent>
                        </Select>
                    </CardHeader>
                    <CardContent className="h-[250px] w-full pl-0">
                        {historyLoading ? <Skeleton className="h-full w-full" /> : (
                            <ResponsiveContainer width="100%" height="100%">
                                <LineChart data={historyData}>
                                    <XAxis dataKey="date" hide />
                                    <YAxis hide />
                                    <Tooltip
                                        contentStyle={{ backgroundColor: 'rgba(23, 23, 23, 0.9)', borderColor: 'rgba(255,255,255,0.1)', color: '#fff', borderRadius: '6px' }}
                                        itemStyle={{ color: '#fff' }}
                                    />
                                    <Line type="monotone" dataKey="image" stroke="var(--color-chart-1)" strokeWidth={2} dot={false} />
                                    <Line type="monotone" dataKey="video" stroke="var(--color-chart-2)" strokeWidth={2} dot={false} />
                                    <Line type="monotone" dataKey="document" stroke="var(--color-chart-3)" strokeWidth={2} dot={false} />
                                </LineChart>
                            </ResponsiveContainer>
                        )}
                    </CardContent>
                </Card>

                {/* 3. Ratings (Scatter - Quality Timeline) */}
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <div className="flex flex-col space-y-1.5">
                            <CardTitle>Quality Timeline</CardTitle>
                            <CardDescription>Rating trends.</CardDescription>
                        </div>
                        <Select value={ratingsRange} onValueChange={setRatingsRange}>
                            <SelectTrigger className="w-[110px] h-8 text-xs">
                                <SelectValue placeholder="Range" />
                            </SelectTrigger>
                            <SelectContent>
                                {filterOptions.map(opt => <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>)}
                            </SelectContent>
                        </Select>
                    </CardHeader>
                    <CardContent className="h-[250px] w-full pl-0">
                        {ratingsLoading ? <Skeleton className="h-full w-full" /> : (
                            <ResponsiveContainer width="100%" height="100%">
                                <ScatterChart>
                                    <XAxis
                                        type="number"
                                        dataKey="x"
                                        name="Date"
                                        domain={['auto', 'auto']}
                                        tickFormatter={(unixTime) => new Date(unixTime).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                                        tick={{ fontSize: 10 }}
                                    />
                                    <YAxis type="number" dataKey="y" name="Rating" domain={[0, 5]} tickCount={6} />
                                    <ZAxis type="number" dataKey="z" name="Size" range={[60, 400]} />
                                    <Tooltip
                                        cursor={{ strokeDasharray: '3 3' }}
                                        content={({ active, payload }) => {
                                            if (active && payload && payload.length) {
                                                const data = payload[0].payload;
                                                return (
                                                    <div className="bg-zinc-900 border border-zinc-800 p-2 rounded shadow-lg text-xs text-white">
                                                        <p className="font-bold mb-1">{data.name}</p>
                                                        <p>Date: {new Date(data.x).toLocaleDateString()}</p>
                                                        <p className="text-yellow-400">Rating: {data.y}/5</p>
                                                        <p className="text-zinc-400">Size: {formatBytes(data.z || 0)}</p>
                                                        <p className="capitalize text-zinc-500">{data.type}</p>
                                                    </div>
                                                );
                                            }
                                            return null;
                                        }}
                                    />
                                    <Scatter name="Files" data={ratingsData} fill="var(--color-chart-1)">
                                        {ratingsData?.map((entry: any, index: number) => (
                                            <Cell key={`cell-${index}`} fill={entry.type === 'image' ? 'var(--color-chart-1)' : entry.type === 'video' ? 'var(--color-chart-2)' : 'var(--color-chart-3)'} />
                                        ))}
                                    </Scatter>
                                </ScatterChart>
                            </ResponsiveContainer>
                        )}
                    </CardContent>
                </Card>
            </div>

            {/* Content Grid */}
            <div className="grid gap-4 md:grid-cols-2">
                {/* Best & Worst Ratings */}
                <Card>
                    <CardHeader>
                        <CardTitle>Best & Worst Ratings</CardTitle>
                        <CardDescription>Highest and lowest rated files.</CardDescription>
                    </CardHeader>
                    <CardContent>
                        {topLoading ? <Skeleton className="h-[200px]" /> : (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                {/* Best Rated */}
                                <div className="space-y-4">
                                    <h3 className="text-sm font-semibold text-green-500 flex items-center gap-2">
                                        <Star className="h-4 w-4 fill-green-500" /> Best Rated
                                    </h3>
                                    {topRated?.best?.length > 0 ? (
                                        <div className="grid gap-3">
                                            {topRated.best.map((file: any) => (
                                                <div
                                                    key={file._id}
                                                    className="flex items-center gap-3 p-2 border rounded-md cursor-pointer hover:bg-muted/50 transition-colors"
                                                    onClick={() => {
                                                        setViewSource('best');
                                                        setSelectedMediaId(file._id);
                                                    }}
                                                >
                                                    <div className="relative h-12 w-12 overflow-hidden rounded bg-muted shrink-0 flex items-center justify-center">
                                                        {file.fileType === 'video' ? (
                                                            <div className="w-full h-full bg-black/10 flex items-center justify-center">
                                                                <Film className="h-5 w-5 opacity-70" />
                                                            </div>
                                                        ) : file.fileType === 'document' ? (
                                                            <FileText className="h-5 w-5 text-muted-foreground" />
                                                        ) : (
                                                            <img
                                                                src={`/api/media/${file._id}/thumbnail?username=${session?.user?.username}&v=3`}
                                                                alt={file.originalName}
                                                                className="w-full h-full object-cover"
                                                                loading="lazy"
                                                                onError={(e) => {
                                                                    e.currentTarget.style.display = 'none';
                                                                }}
                                                            />
                                                        )}
                                                    </div>
                                                    <div className="flex-1 min-w-0">
                                                        <p className="text-xs font-medium leading-tight break-words mb-1 line-clamp-2" title={file.originalName}>{file.originalName}</p>
                                                        <div className="flex items-center gap-1 text-green-500">
                                                            <Star className="h-3 w-3 fill-current" />
                                                            <span className="text-xs font-bold">{file.rating}</span>
                                                        </div>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    ) : <p className="text-sm text-muted-foreground">No ratings yet.</p>}
                                </div>

                                {/* Worst Rated */}
                                <div className="space-y-4">
                                    <h3 className="text-sm font-semibold text-red-500 flex items-center gap-2">
                                        <Star className="h-4 w-4 fill-red-500" /> Worst Rated
                                    </h3>
                                    {topRated?.worst?.length > 0 ? (
                                        <div className="grid gap-3">
                                            {topRated.worst.map((file: any) => (
                                                <div
                                                    key={file._id}
                                                    className="flex items-center gap-3 p-2 border rounded-md cursor-pointer hover:bg-muted/50 transition-colors"
                                                    onClick={() => {
                                                        setViewSource('worst');
                                                        setSelectedMediaId(file._id);
                                                    }}
                                                >
                                                    <div className="relative h-12 w-12 overflow-hidden rounded bg-muted shrink-0 flex items-center justify-center">
                                                        {file.fileType === 'video' ? (
                                                            <div className="w-full h-full bg-black/10 flex items-center justify-center">
                                                                <Film className="h-5 w-5 opacity-70" />
                                                            </div>
                                                        ) : file.fileType === 'document' ? (
                                                            <FileText className="h-5 w-5 text-muted-foreground" />
                                                        ) : (
                                                            <img
                                                                src={`/api/media/${file._id}/thumbnail?username=${session?.user?.username}&v=3`}
                                                                alt={file.originalName}
                                                                className="w-full h-full object-cover"
                                                                loading="lazy"
                                                                onError={(e) => {
                                                                    e.currentTarget.style.display = 'none';
                                                                }}
                                                            />
                                                        )}
                                                    </div>
                                                    <div className="flex-1 min-w-0">
                                                        <p className="text-xs font-medium leading-tight break-words mb-1 line-clamp-2" title={file.originalName}>{file.originalName}</p>
                                                        <div className="flex items-center gap-1 text-red-500">
                                                            <Star className="h-3 w-3 fill-current" />
                                                            <span className="text-xs font-bold">{file.rating}</span>
                                                        </div>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    ) : <p className="text-sm text-muted-foreground">No ratings yet.</p>}
                                </div>
                            </div>
                        )}
                    </CardContent>
                </Card>

                {/* Recent Backups */}
                <Card>
                    <CardHeader>
                        <CardTitle>Recent Backups</CardTitle>
                        <CardDescription>Recently added files.</CardDescription>
                    </CardHeader>
                    <CardContent>
                        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
                            {recentLoading ? Array(6).fill(0).map((_, i) => <Skeleton key={i} className="h-24 w-full" />) : (
                                recent?.map((file: any) => (
                                    <div
                                        key={file._id}
                                        className="relative aspect-square bg-muted rounded-md overflow-hidden group cursor-pointer border"
                                        onClick={() => {
                                            setViewSource('recent');
                                            setSelectedMediaId(file._id);
                                        }}
                                    >
                                        {/* Thumbnail */}
                                        <div className="w-full h-full flex items-center justify-center bg-muted relative">
                                            {/* Fallback Icon */}
                                            <div className="absolute inset-0 flex flex-col items-center justify-center p-2 text-center text-muted-foreground -z-10">
                                                {file.fileType === 'video' ? <Film className="h-8 w-8 mb-2 opacity-50" /> :
                                                    file.fileType === 'document' ? <FileText className="h-8 w-8 mb-2 opacity-50" /> :
                                                        <ImageIcon className="h-8 w-8 mb-2 opacity-50" />}
                                                {file.fileType === 'document' && <p className="text-[10px] break-all line-clamp-2 px-1">{file.originalName}</p>}
                                            </div>

                                            {file.fileType === 'video' ? (
                                                <video
                                                    src={`/api/media/${file._id}/file?username=${session?.user?.username}`}
                                                    className="w-full h-full object-cover transition-transform group-hover:scale-105 relative z-10"
                                                    muted
                                                    preload="metadata"
                                                    onMouseOver={(e) => e.currentTarget.play()}
                                                    onMouseOut={(e) => {
                                                        e.currentTarget.pause();
                                                        e.currentTarget.currentTime = 0;
                                                    }}
                                                />
                                            ) : file.fileType === 'document' ? (
                                                <div className="w-full h-full flex flex-col items-center justify-center relative z-10 bg-secondary/50 text-muted-foreground p-2">
                                                    <FileText className="h-8 w-8 mb-2" />
                                                    <span className="text-[10px] text-center font-medium line-clamp-2 break-all">{file.originalName}</span>
                                                </div>
                                            ) : (
                                                <img
                                                    src={`/api/media/${file._id}/thumbnail?username=${session?.user?.username}&v=3`}
                                                    alt={file.originalName}
                                                    className="w-full h-full object-cover transition-transform group-hover:scale-105 relative z-10"
                                                    loading="lazy"
                                                    onError={(e) => {
                                                        e.currentTarget.style.display = 'none';
                                                    }}
                                                />
                                            )}
                                        </div>

                                        {/* Overlay */}
                                        <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center z-20">
                                            <span className="text-xs text-white uppercase font-bold tracking-wider">View</span>
                                        </div>
                                    </div>
                                ))
                            )}
                            {recent?.length === 0 && !recentLoading && <p className="col-span-full text-center text-muted-foreground py-4">No recent files.</p>}
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* Custom Detail Dialog */}
            <MediaLightbox
                files={lightboxFiles}
                selectedMediaId={selectedMediaId}
                onClose={() => {
                    setSelectedMediaId(null);
                    setTimeout(() => setViewSource(null), 300);
                }}
                onSelectedMediaIdChange={setSelectedMediaId}
            />
        </div>
    )
}
