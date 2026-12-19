"use client"
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { useUser } from '@clerk/nextjs'
import UploadExample from '@/components/FileUpload'
import { IndexingStatusBadge } from '@/components/IndexingStatusBadge'
import { VideoPlayer } from '@/components/VideoPlayer'
import { isVideo, type VideoStatus } from '@/lib/video/types'
import { AppShell } from '@/components/app/AppShell'
import prettyBytes from 'pretty-bytes'
import {
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  File as FileIcon,
  Folder,
  FolderOpen,
  FolderPlus,
  HardDrive,
  LayoutGrid,
  Link2,
  List,
  Loader2,
  MoreHorizontal,
  Pencil,
  CirclePlay,
  Clapperboard,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import { FileIcon as TypeIcon, defaultStyles, type DefaultExtensionType } from 'react-file-icon'
import { Table, TableHead, TableHeader, TableBody, TableRow, TableCell } from "@/components/ui/table"
import { Skeleton } from "@/components/ui/skeleton"
import { useToast } from "@/components/ui/toast"
import dateFormat from 'dateformat'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  MEDIA_SIZE_OPTIONS,
  MEDIA_TYPE_OPTIONS,
  ROOT_FOLDER_ID,
} from "@/lib/media/filters"
import { cn } from "@/lib/utils"
import type { MediaSizeFilter, MediaTypeFilter } from "@/schemas/mediaQuerySchema"

export interface File extends Partial<VideoStatus> {
  id: string
  name: string
  path: string
  size: number
  type: string
  fileUrl: string
  thumbnailUrl: string
  userId: string
  parentId?: string | null
  isFolder: boolean
  isStarred: boolean
  isTrash: boolean
  indexingStatus?: 'INVALID' | 'PENDING' | 'INPROGRESS' | 'COMPLETED' | 'FAILED'
  indexError?: string | null
  chunkCount?: number | null
  indexedAt?: string | null
  createdAt: string
  updatedAt: string
}

const INDEX_STATES = new Set(['PENDING', 'INPROGRESS', 'COMPLETED', 'FAILED'])

const extensionOf = (fileName: string) => {
  const dot = fileName.lastIndexOf('.')
  return dot > 0 ? fileName.slice(dot + 1).toLowerCase() : ''
}

/** A document page in the theme palette. The extension label is only
 *  drawn when the icon is large enough to read it. */
function TypeGlyph({ name, label, className }: { name: string; label?: boolean; className: string }) {
  const ext = extensionOf(name)
  const base = defaultStyles[ext as DefaultExtensionType]
  const style = {
    ...base,
    color: "var(--primary)",
    foldColor: "var(--muted-foreground)",
    labelColor: "var(--primary)",
    labelTextColor: "var(--primary-foreground)",
    glyphColor: "var(--primary-foreground)",
  }
  return (
    <span className={cn('block shrink-0', className)} aria-hidden>
      <TypeIcon extension={label ? ext : ''} labelUppercase radius={4} {...style} />
    </span>
  )
}

const isImage = (item: File) =>
  !item.isFolder && /^image/.test(item.type || '') && Boolean(item.thumbnailUrl)

function FileGlyph({ item, size }: { item: File; size: 'sm' | 'lg' }) {
  if (item.isFolder) {
    return size === 'sm' ? (
      <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-highlight">
        <Folder className="size-4 fill-highlight/20" />
      </span>
    ) : (
      <Folder className="size-12 fill-highlight/15 text-highlight" strokeWidth={1.5} />
    )
  }
  if (size === 'sm' && isImage(item)) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={item.thumbnailUrl} alt="" className="size-8 shrink-0 rounded-md object-cover ring-1 ring-border" />
    )
  }
  return size === 'sm' ? (
    <span className="flex size-8 shrink-0 items-center justify-center">
      <TypeGlyph name={item.name} className="w-[22px]" />
    </span>
  ) : (
    <TypeGlyph name={item.name} label className="w-14" />
  )
}

function ItemActions({
  item,
  canRename,
  deleting,
  onRename,
  onCopy,
  onOpen,
  onDelete,
  onConvert,
  onPlay,
}: {
  item: File
  canRename: boolean
  deleting: boolean
  onRename: () => void
  onCopy: () => void
  onOpen: () => void
  onDelete: () => void
  onConvert: () => void
  onPlay: () => void
}) {
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          className="text-muted-foreground data-[state=open]:bg-accent data-[state=open]:text-foreground"
          aria-label="More actions"
          title="More actions"
          disabled={deleting}
        >
          {deleting ? <Loader2 className="size-4 animate-spin" /> : <MoreHorizontal className="size-4" />}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        {!item.isFolder && isVideo(item.path, item.type) && (
          item.streamStatus === "READY" ? (
            <DropdownMenuItem onSelect={onPlay}><CirclePlay />Play stream</DropdownMenuItem>
          ) : (
            <DropdownMenuItem onSelect={onConvert} disabled={item.streamStatus === "QUEUED" || item.streamStatus === "CONVERTING"}>
              <Clapperboard />
              {item.streamStatus === "FAILED" ? "Retry conversion" : item.streamStatus ? "Preparing stream" : "Make this streamable"}
            </DropdownMenuItem>
          )
        )}
        {!item.isFolder && (
          <>
            <DropdownMenuItem onSelect={onOpen}>
              <ExternalLink />
              Open in new tab
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={onCopy}>
              <Link2 />
              Copy link
            </DropdownMenuItem>
          </>
        )}
        {canRename && (
          <DropdownMenuItem onSelect={onRename}>
            <Pencil />
            Rename
          </DropdownMenuItem>
        )}
        {(!item.isFolder || canRename) && <DropdownMenuSeparator />}
        <DropdownMenuItem variant="destructive" onSelect={onDelete}>
          <Trash2 />
          Move to Trash
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function Status({ item }: { item: File }) {
  if (item.isFolder || !item.indexingStatus || !INDEX_STATES.has(item.indexingStatus)) {
    return null
  }
  return <IndexingStatusBadge status={item.indexingStatus} error={item.indexError} />
}

function StreamStatus({ item, onPlay }: { item: File; onPlay: () => void }) {
  if (!item.streamStatus) return null
  if (item.streamStatus === "READY") {
    return (
      <button type="button" onClick={onPlay} aria-label={`Play ${item.name}`} title="Play stream"
        className="inline-flex shrink-0 items-center rounded-md text-success hover:text-foreground">
        <CirclePlay className="size-5" />
      </button>
    )
  }
  if (item.streamStatus === "FAILED") {
    return <span role="status" className="shrink-0 text-xs text-destructive" title="Retry from More actions">Failed</span>
  }
  return (
    <span role="status" className="inline-flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
      <Loader2 className="size-3 animate-spin" />
      {item.streamStatus === "QUEUED" ? "Queued" : item.streamProgress ? `${item.streamProgress}%` : "Encoding"}
    </span>
  )
}

function DashboardSkeleton() {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center" aria-busy="true">
      <Skeleton className="size-6  rounded-full bg-muted" />
    </div>
  )
}

const Page: React.FC = () => {
  const [playing, setPlaying] = useState<File | null>(null)
  const [media, setMedia] = useState<File[]>([])
  const [folderName, setFolderName] = useState<string>('')
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('list')
  const uploadRef = useRef<HTMLInputElement>(null)
  const prevFolderIdRef = useRef<string | null>(null)
  const hasFetchedMediaRef = useRef(false)
  const [folderHierarchy, setFolderHierarchy] = useState<[string, string][]>([[ROOT_FOLDER_ID, ""]])
  const [deletingFiles, setDeletingFiles] = useState<Set<string>>(new Set())
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [renamingFile, setRenamingFile] = useState<File | null>(null)
  const [renameDialogOpen, setRenameDialogOpen] = useState<boolean>(false)
  const [newFileName, setNewFileName] = useState<string>('')
  const [isRenaming, setIsRenaming] = useState<boolean>(false)
  const [isCreatingFolder, setIsCreatingFolder] = useState<boolean>(false)
  const [newFolderOpen, setNewFolderOpen] = useState<boolean>(false)
  const [searchInput, setSearchInput] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState<MediaTypeFilter>('all')
  const [sizeFilter, setSizeFilter] = useState<MediaSizeFilter>('all')

  const { isSignedIn, user } = useUser()
  const [isMobile, setIsMobile] = useState(false)

  const currentFolderId = folderHierarchy[folderHierarchy.length - 1][0]
  const hasActiveFilters =
    Boolean(debouncedSearch) || typeFilter !== 'all' || sizeFilter !== 'all'

  useEffect(() => {
    // Check if mobile on mount
    const checkMobile = () => {
      setIsMobile(window.innerWidth < 640) // sm breakpoint
    }
    
    checkMobile()
    window.addEventListener('resize', checkMobile)
    
    return () => window.removeEventListener('resize', checkMobile)
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim())
    }, 300)
    return () => window.clearTimeout(timer)
  }, [searchInput])

  const toast = useToast()
  const notifyError = useCallback((message: string) => toast(message, { tone: "danger", duration: 5000 }), [toast])

  const notifySuccess = useCallback((message: string) => toast(message, { tone: "success", duration: 5000 }), [toast])

  const fetchUserMedia = useCallback(async (options?: {
    silent?: boolean
    parentId?: string
    q?: string
    type?: MediaTypeFilter
    size?: MediaSizeFilter
  }) => {
    const silent = options?.silent ?? false
    if (!silent) {
      setIsLoading(true)
    }
    try {
      const params = new URLSearchParams()
      params.set('parentId', options?.parentId ?? currentFolderId)
      const q = options?.q ?? debouncedSearch
      if (q) params.set('q', q)
      const type = options?.type ?? typeFilter
      if (type !== 'all') params.set('type', type)
      const size = options?.size ?? sizeFilter
      if (size !== 'all') params.set('size', size)

      const response = await fetch(`/api/media?${params.toString()}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      })
      const data = await response.json()
      if (Array.isArray(data)) {
        setMedia(data)
      } else if (!silent && data?.error) {
        notifyError(typeof data.error === 'string' ? data.error : 'Failed to fetch files')
      }
    } catch (error) {
      if (!silent) {
        notifyError('Failed to fetch files')
      }
      console.error('Error fetching files:', error)
    } finally {
      if (!silent) {
        setIsLoading(false)
      }
    }
  }, [notifyError, currentFolderId, debouncedSearch, typeFilter, sizeFilter])

  useEffect(() => {
    if (!isSignedIn) return
    const folderChanged = prevFolderIdRef.current !== currentFolderId
    prevFolderIdRef.current = currentFolderId
    // Avoid skeleton flash while typing/searching; still show loading on first load / folder change.
    const silent = hasFetchedMediaRef.current && !folderChanged
    void fetchUserMedia({ silent }).finally(() => {
      hasFetchedMediaRef.current = true
    })
  }, [isSignedIn, fetchUserMedia, currentFolderId])

  const refresh = useRef(fetchUserMedia)
  useEffect(() => { refresh.current = fetchUserMedia }, [fetchUserMedia])

  // Server-push indexing updates (SSE), no client polling
  useEffect(() => {
    if (!isSignedIn) return

    const source = new EventSource('/api/files/indexing-stream')

    source.addEventListener('ready', () => {
      // A conversion may have finished between loading the folder and
      // connecting to SSE, or during a reconnect.
      if (hasFetchedMediaRef.current) void refresh.current({ silent: true })
    })
    source.addEventListener('video', event => {
      const { fileId, streamStatus, streamProgress } = JSON.parse(event.data) as VideoStatus & { fileId: string }
      setMedia(rows => rows.map(row => row.id === fileId ? { ...row, streamStatus, streamProgress } : row))
    })

    source.addEventListener('indexing', (event) => {
      try {
        const payload = JSON.parse((event as MessageEvent).data) as {
          fileId: string
          indexingStatus: File['indexingStatus']
          indexError?: string | null
          chunkCount?: number | null
          indexedAt?: string | null
        }
        setMedia((prev) =>
          prev.map((file) =>
            file.id === payload.fileId
              ? {
                  ...file,
                  indexingStatus: payload.indexingStatus,
                  indexError: payload.indexError ?? null,
                  chunkCount: payload.chunkCount ?? file.chunkCount,
                  indexedAt: payload.indexedAt ?? file.indexedAt,
                }
              : file
          )
        )
      } catch (error) {
        console.error('Failed to parse indexing event', error)
      }
    })

    source.onerror = () => {
      // Browser will auto-reconnect EventSource
    }

    return () => {
      source.close()
    }
  }, [isSignedIn])

  if (!isSignedIn) return <DashboardSkeleton />

  // Listings are already scoped/filtered by GET /api/media (current folder + search/type/size).
  const currentFiles = media
  const isLoadingFiles = isLoading

  const clearFilters = () => {
    setSearchInput('')
    setDebouncedSearch('')
    setTypeFilter('all')
    setSizeFilter('all')
  }

  const typeFilterLabel =
    MEDIA_TYPE_OPTIONS.find((option) => option.value === typeFilter)?.label ?? 'All types'
  const sizeFilterLabel =
    MEDIA_SIZE_OPTIONS.find((option) => option.value === sizeFilter)?.label ?? 'Any size'

  const handleFileUploadComplete = (file?: File) => {
    if (file) {
      setMedia(prev => {
        if (prev.some(item => item.id === file.id)) return prev
        return [file, ...prev]
      })
    }
    void fetchUserMedia({ silent: true })
  }

  const handleRename = async () => {
    if (!renamingFile || !newFileName.trim() || newFileName.trim() === renamingFile.name || isRenaming) return

    setIsRenaming(true)
    try {
      const response = await fetch('/api/rename', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          fileId: renamingFile.id,
          newName: newFileName.trim(),
          userId: user?.id,
        }),
      })
      const data = await response.json()
      if (data.success) {
        const nextName = newFileName.trim()
        setMedia(prev =>
          prev.map(item =>
            item.id === renamingFile.id ? { ...item, name: nextName } : item
          )
        )
        if (renamingFile.isFolder) {
          setFolderHierarchy(prev =>
            prev.map(([id, name]) =>
              id === renamingFile.id ? [id, nextName] : [id, name]
            )
          )
        }
        void fetchUserMedia({ silent: true })
        notifySuccess(data.message)
        setRenameDialogOpen(false)
        setRenamingFile(null)
        setNewFileName('')
      } else {
        notifyError(data.message || 'Failed to rename')
      }
    } catch {
      notifyError('Failed to rename')
    } finally {
      setIsRenaming(false)
    }
  }

  const handleCreateFolder = async () => {
    if (!folderName.trim() || isCreatingFolder) return
    setIsCreatingFolder(true)
    try {
      const response = await fetch('/api/folders/create', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: folderName,
          userId: user.id,
          parentId: currentFolderId,
        }),
      })
      const data = await response.json()
      if (data.success) {
        setFolderName('')
        setNewFolderOpen(false)
        if (data.folder) {
          setMedia(prev => {
            if (prev.some(item => item.id === data.folder.id)) return prev
            return [data.folder, ...prev]
          })
        }
        void fetchUserMedia({ silent: true })
        notifySuccess("Folder created successfully")
      } else {
        notifyError(data.message)
      }
    } catch {
      notifyError('Failed to create folder')
    } finally {
      setIsCreatingFolder(false)
    }
  }

  const handleDelete = async (item: File) => {
    try {
      setDeletingFiles(prev => new Set(prev).add(item.id))
      const endpoint = item.isFolder ? '/api/folders/delete' : '/api/delete-media'
      const response = await fetch(endpoint, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          fileId: item.id,
          userId: user.id,
        }),
      })
      const data = await response.json()
      if (response.ok && data.message) {
        setMedia(prev =>
          prev.filter(file =>
            file.id !== item.id && file.parentId !== item.id
          )
        )
        void fetchUserMedia({ silent: true })
        notifySuccess(`${item.isFolder ? 'Folder' : 'File'} moved to Trash`)
      } else {
        notifyError(data.error || 'Could not move item to Trash')
      }
    } catch {
      notifyError('Could not move item to Trash')
    } finally {
      setDeletingFiles(prev => {
        const newSet = new Set(prev)
        newSet.delete(item.id)
        return newSet
      })
    }
  }

  const openFolder = (item: File) => {
    if (!item.isFolder) return
    setFolderHierarchy(prev => [...prev, [item.id, item.name]])
  }

  const copyLink = (item: File) => {
    navigator.clipboard.writeText(item.fileUrl)
    notifySuccess("File URL copied to clipboard")
  }

  const openFile = (item: File) => window.open(item.fileUrl, '_blank')

  const startRename = (item: File) => {
    setRenamingFile(item)
    setNewFileName(item.name)
    setRenameDialogOpen(true)
  }

  const hierarchy = folderHierarchy
  const rootLabel = 'My files'
  const crumbLabel = (idx: number) => (idx === 0 ? rootLabel : hierarchy[idx][1] || 'Untitled')
  const pageTitle = crumbLabel(hierarchy.length - 1)
  const showList = isMobile || viewMode === 'list'

  const navigateTo = (idx: number) => {
    setFolderHierarchy(prev => prev.slice(0, idx + 1))
  }

  const requestStream = async (item: File) => {
    setMedia(rows => rows.map(row => row.id === item.id ? { ...row, streamStatus: "QUEUED" } : row))
    try {
      const response = await fetch(`/api/videos/${item.id}`, { method: "POST" })
      const data = await response.json()
      if (!response.ok) notifyError(data.error || "Could not start conversion")
    } catch {
      notifyError("Could not start conversion")
    } finally {
      void fetchUserMedia({ silent: true })
    }
  }

  const actionsFor = (item: File) => ({
    item,
    canRename: true,
    deleting: deletingFiles.has(item.id),
    onRename: () => startRename(item),
    onCopy: () => copyLink(item),
    onOpen: () => openFile(item),
    onDelete: () => void handleDelete(item),
    onPlay: () => setPlaying(item),
    onConvert: () => void requestStream(item),
  })

  const meta = (item: File) =>
    item.isFolder ? 'Folder' : `${prettyBytes(item.size)} · ${dateFormat(item.createdAt, "mmm d, yyyy")}`

  const filterButton = (active: boolean) =>
    cn(
      "h-9 shrink-0 gap-1.5 font-normal",
      active && "border-highlight/30 bg-muted text-highlight hover:bg-muted hover:text-highlight"
    )

  return (
    <AppShell>
      <main data-file-browser className="min-h-0 flex-1">
        <div className="mx-auto flex h-full w-full max-w-6xl flex-col px-4 py-6 sm:px-6 lg:px-10 lg:py-9 [@media(max-height:500px)]:py-2">
          <>
              <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div className="min-w-0">
                  {hierarchy.length > 1 && (
                    <nav aria-label="Breadcrumb" className="mb-1.5 flex min-w-0 items-center gap-1 overflow-x-auto text-sm text-muted-foreground scrollbar-hide">
                      {hierarchy.slice(0, -1).map((item, idx) => (
                        <React.Fragment key={item[0]}>
                          <button
                            type="button"
                            onClick={() => navigateTo(idx)}
                            className="shrink-0 whitespace-nowrap rounded-sm transition-colors hover:text-foreground"
                          >
                            {crumbLabel(idx)}
                          </button>
                          <ChevronRight className="size-3.5 shrink-0 opacity-50" />
                        </React.Fragment>
                      ))}
                    </nav>
                  )}
                  <div className="flex min-w-0 items-center gap-1.5">
                    {hierarchy.length > 1 && (
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        className="-ml-2 shrink-0 text-muted-foreground"
                        onClick={() => navigateTo(hierarchy.length - 2)}
                        aria-label="Go back"
                        title="Go back"
                      >
                        <ArrowLeft className="size-4" />
                      </Button>
                    )}
                    <h1 className="truncate text-2xl font-medium tracking-tight sm:text-3xl">{pageTitle}</h1>
                  </div>
                </div>

                <div className="grid shrink-0 grid-cols-2 gap-2 sm:flex sm:items-center">
                  <Button variant="outline" onClick={() => setNewFolderOpen(true)}>
                    <FolderPlus className="size-4" />
                    New folder
                  </Button>
                  <UploadExample
                    fileInputRef={uploadRef}
                    parentId={currentFolderId}
                    onUploadComplete={handleFileUploadComplete}
                  />
                </div>
              </div>

              <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:items-center [@media(max-height:500px)]:mt-2">
                  <div className="relative w-full sm:max-w-xs">
                    <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      value={searchInput}
                      onChange={(e) => setSearchInput(e.target.value)}
                      placeholder="Search this folder"
                      className="h-9 pl-9 pr-9"
                      aria-label="Search file names in current folder"
                    />
                    {searchInput && (
                      <button
                        type="button"
                        className="absolute right-2 top-1/2 flex size-6 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                        onClick={() => {
                          setSearchInput('')
                          setDebouncedSearch('')
                        }}
                        aria-label="Clear search"
                        title="Clear search"
                      >
                        <X className="size-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2 overflow-x-auto scrollbar-hide">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="outline" className={filterButton(typeFilter !== 'all')}>
                          <FileIcon className="size-4" />
                          {typeFilterLabel}
                          <ChevronDown className="size-3.5 opacity-60" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="start" className="w-48">
                        <DropdownMenuLabel>File type</DropdownMenuLabel>
                        <DropdownMenuSeparator />
                        <DropdownMenuRadioGroup
                          value={typeFilter}
                          onValueChange={(value) => setTypeFilter(value as MediaTypeFilter)}
                        >
                          {MEDIA_TYPE_OPTIONS.map((option) => (
                            <DropdownMenuRadioItem key={option.value} value={option.value}>
                              {option.label}
                            </DropdownMenuRadioItem>
                          ))}
                        </DropdownMenuRadioGroup>
                      </DropdownMenuContent>
                    </DropdownMenu>

                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="outline" className={filterButton(sizeFilter !== 'all')}>
                          <HardDrive className="size-4" />
                          {sizeFilterLabel}
                          <ChevronDown className="size-3.5 opacity-60" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="start" className="w-52">
                        <DropdownMenuLabel>File size</DropdownMenuLabel>
                        <DropdownMenuSeparator />
                        <DropdownMenuRadioGroup
                          value={sizeFilter}
                          onValueChange={(value) => setSizeFilter(value as MediaSizeFilter)}
                        >
                          {MEDIA_SIZE_OPTIONS.map((option) => (
                            <DropdownMenuRadioItem key={option.value} value={option.value}>
                              <span className="flex flex-col">
                                <span>{option.label}</span>
                                {option.value !== 'all' && (
                                  <span className="text-xs text-muted-foreground">{option.description}</span>
                                )}
                              </span>
                            </DropdownMenuRadioItem>
                          ))}
                        </DropdownMenuRadioGroup>
                      </DropdownMenuContent>
                    </DropdownMenu>

                    {hasActiveFilters && (
                      <Button
                        type="button"
                        variant="ghost"
                        className="h-9 shrink-0 gap-1.5 font-normal text-muted-foreground"
                        onClick={clearFilters}
                        aria-label="Clear search and filters"
                        title="Clear search and filters"
                      >
                        <X className="size-4" />
                        Clear
                      </Button>
                    )}
                  </div>

                  <div className="ml-auto hidden items-center gap-3 sm:flex">
                    {!isLoadingFiles && (
                      <span className="whitespace-nowrap text-sm text-muted-foreground tabular-nums">
                        {currentFiles.length} {currentFiles.length === 1 ? 'item' : 'items'}
                      </span>
                    )}
                    <div className="flex card-chai p-0.5" role="group" aria-label="View">
                      {([['list', List, 'List view'], ['grid', LayoutGrid, 'Grid view']] as const).map(([mode, Icon, label]) => (
                        <button
                          key={mode}
                          type="button"
                          aria-pressed={viewMode === mode}
                          aria-label={label}
                          title={label}
                          onClick={() => setViewMode(mode)}
                          className={cn(
                            "flex size-7 items-center justify-center rounded-md transition-colors",
                            viewMode === mode ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground"
                          )}
                        >
                          <Icon className="size-4" />
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

              <div
                key={currentFolderId}
                role="region"
                aria-label="Files"
                tabIndex={0}
                className="mt-4 min-h-0 overflow-y-auto overscroll-contain rounded-xl [@media(max-height:500px)]:mt-2 [&_[data-slot=table-frame]]:overflow-visible"
              >
                {isLoadingFiles ? (
                  showList ? (
                    <div className="overflow-hidden card-chai">
                      <div className="h-9 border-b bg-muted/40" />
                      <div className="divide-y">
                        {[62, 48, 70, 54, 40, 58].map((w, index) => (
                          <div key={index} className="flex h-14 animate-pulse items-center gap-3 px-4">
                            <div className="size-8 rounded-md bg-muted" />
                            <div className="h-3 rounded bg-muted" style={{ width: `${w * 0.5}%` }} />
                            <div className="ml-auto hidden h-3 w-16 rounded bg-muted sm:block" />
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                      {[...Array(10)].map((_, index) => (
                        <div key={index} className="animate-pulse overflow-hidden card-chai">
                          <div className="aspect-[4/3] bg-muted/60" />
                          <div className="space-y-2 p-3">
                            <div className="h-3 w-3/4 rounded bg-muted" />
                            <div className="h-2.5 w-1/2 rounded bg-muted" />
                          </div>
                        </div>
                      ))}
                    </div>
                  )
                ) : currentFiles.length === 0 ? (
                  <div className="card-chai flex flex-col items-center justify-center px-6 py-20 text-center">
                    <span className="mb-4 flex size-11 items-center justify-center rounded-xl bg-muted text-muted-foreground">
                      {hasActiveFilters ? <Search className="size-5" /> : <FolderOpen className="size-5" />}
                    </span>
                    <p className="font-medium">
                      {hasActiveFilters ? 'No matching files' : 'This folder is empty'}
                    </p>
                    <p className="mt-1 max-w-sm text-sm text-muted-foreground">
                      {hasActiveFilters
                        ? 'Try a different name, type, or size filter in this folder'
                        : 'Upload files or create a folder to get started'}
                    </p>
                    {hasActiveFilters && (
                      <Button variant="outline" className="mt-5" onClick={clearFilters}>
                        Clear filters
                      </Button>
                    )}
                    {!hasActiveFilters && (
                      <div className="mt-5 flex flex-wrap justify-center gap-2">
                        <Button onClick={() => uploadRef.current?.click()}>
                          <Upload className="size-4" />
                          Upload a file
                        </Button>
                        <Button variant="outline" onClick={() => setNewFolderOpen(true)}>
                          <FolderPlus className="size-4" />
                          New folder
                        </Button>
                      </div>
                    )}
                  </div>
                ) : showList ? (
                  <Table className="w-full table-fixed text-sm">
                      <TableHeader className="sticky top-0 z-10 border-b bg-muted text-left text-xs text-muted-foreground">
                        <TableRow>
                          <TableHead className="h-9 px-4 font-medium">Name</TableHead>
                          <TableHead className="hidden w-24 px-3 text-right font-medium sm:table-cell">Size</TableHead>
                          <TableHead className="hidden w-36 px-3 font-medium lg:table-cell">Uploaded</TableHead>
                          <TableHead className="w-24 px-2"><span className="sr-only">Actions</span></TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody className="divide-y">
                        {currentFiles.map(item => (
                          <TableRow
                            key={item.id}
                            className={cn("group h-14 transition-colors hover:bg-muted/40", item.isFolder && "cursor-pointer")}
                            onClick={item.isFolder ? () => openFolder(item) : undefined}
                          >
                            <TableCell className="px-4">
                              <div className="flex min-w-0 items-center gap-3">
                                <FileGlyph item={item} size="sm" />
                                <div className="min-w-0">
                                  {item.isFolder ? (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation()
                                        openFolder(item)
                                      }}
                                      className="block max-w-full truncate text-left font-medium hover:underline hover:underline-offset-4"
                                    >
                                      {item.name}
                                    </button>
                                  ) : (
                                    <span className="flex min-w-0 items-center gap-1.5">
                                      <span className="truncate font-medium" title={item.name}>{item.name}</span>
                                      <Status item={item} />
                                      <StreamStatus item={item} onPlay={() => setPlaying(item)} />
                                    </span>
                                  )}
                                  <span className="block truncate text-xs text-muted-foreground sm:hidden">{meta(item)}</span>
                                </div>
                              </div>
                            </TableCell>
                            <TableCell className="hidden px-3 text-right text-muted-foreground tabular-nums sm:table-cell">
                              {item.isFolder ? <span className="text-muted-foreground/60">–</span> : prettyBytes(item.size)}
                            </TableCell>
                            <TableCell className="hidden px-3 text-muted-foreground lg:table-cell">
                              {dateFormat(item.createdAt, "mmm d, yyyy")}
                            </TableCell>
                            <TableCell className="px-2" onClick={(e) => e.stopPropagation()}>
                              <div className="flex items-center justify-end gap-0.5">
                                {!item.isFolder && (
                                  <Button
                                    variant="ghost"
                                    size="icon-sm"
                                    className="hidden text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 sm:inline-flex"
                                    onClick={() => copyLink(item)}
                                    aria-label="Copy link"
                                    title="Copy link"
                                  >
                                    <Link2 className="size-4" />
                                  </Button>
                                )}
                                <ItemActions {...actionsFor(item)} />
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                ) : (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                    {currentFiles.map(item => {
                      const preview = isImage(item) ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={item.thumbnailUrl} alt="" className="size-full object-cover" />
                      ) : (
                        <FileGlyph item={item} size="lg" />
                      )
                      const previewClass = "flex aspect-[4/3] w-full items-center justify-center overflow-hidden border-b bg-muted/40"
                      return (
                        <div key={item.id} className="group flex flex-col overflow-hidden card-chai transition-colors hover:border-foreground/20">
                          {item.isFolder ? (
                            <button type="button" className={previewClass} onClick={() => openFolder(item)} aria-label={`Open ${item.name}`}>
                              {preview}
                            </button>
                          ) : (
                            <div className={previewClass}>{preview}</div>
                          )}
                          <div className="flex items-start gap-1 py-2.5 pl-3 pr-1.5">
                            <div className="min-w-0 flex-1 pt-0.5">
                              <p className="flex min-w-0 items-center gap-1.5 font-montserrat text-sm font-medium">
                                <span className="truncate" title={item.name}>{item.name}</span>
                                <StreamStatus item={item} onPlay={() => setPlaying(item)} />
                                {item.indexingStatus === 'COMPLETED' && <Status item={item} />}
                              </p>
                              <div className="mt-1 flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
                                <span className="truncate">{item.isFolder ? 'Folder' : prettyBytes(item.size)}</span>
                                {item.indexingStatus !== 'COMPLETED' && <Status item={item} />}
                              </div>
                            </div>
                            <ItemActions {...actionsFor(item)} />
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
          </>
        </div>
      </main>

      {playing && <VideoPlayer file={playing} onClose={() => setPlaying(null)} />}
      <Dialog
        open={newFolderOpen}
        onOpenChange={(open) => {
          setNewFolderOpen(open)
          if (!open) setFolderName('')
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New folder</DialogTitle>
            <DialogDescription>Create a folder in {pageTitle}.</DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void handleCreateFolder()
            }}
          >
            <Input
              autoFocus
              aria-label="Folder name"
              placeholder="Folder name"
              value={folderName}
              onChange={(e) => setFolderName(e.target.value)}
            />
            <DialogFooter className="mt-5">
              <Button type="button" variant="outline" onClick={() => setNewFolderOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={!folderName.trim() || isCreatingFolder}>
                {isCreatingFolder && <Loader2 className="size-4 animate-spin" />}
                Create folder
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={renameDialogOpen} onOpenChange={setRenameDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rename {renamingFile?.isFolder ? 'folder' : 'file'}</DialogTitle>
            <DialogDescription>
              Enter a new name for {renamingFile?.isFolder ? 'this folder' : 'this file'}.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              handleRename()
            }}
          >
            <Input
              autoFocus
              value={newFileName}
              onChange={(e) => setNewFileName(e.target.value)}
              aria-label="Enter new name"
              placeholder="Enter new name"
            />
            <DialogFooter className="mt-5">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setRenameDialogOpen(false)
                  setRenamingFile(null)
                  setNewFileName('')
                }}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={!newFileName.trim() || newFileName.trim() === renamingFile?.name || isRenaming}
              >
                {isRenaming && <Loader2 className="size-4 animate-spin" />}
                {isRenaming ? 'Renaming…' : 'Rename'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

    </AppShell>
  )
}

export default Page
