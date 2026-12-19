"use client"

import { useUser } from "@clerk/nextjs";
import {
    ImageKitAbortError,
    ImageKitInvalidRequestError,
    ImageKitServerError,
    ImageKitUploadNetworkError,
    upload,
} from "@imagekit/next";
import { useState, type RefObject } from "react";
import { Button } from "@/components/ui/button";
import { isVideo } from "@/lib/video/types"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Loader2, Upload } from "lucide-react";
import { useToast } from "@/components/ui/toast"

interface UploadedFile {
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
    indexingStatus?: "INVALID" | "PENDING" | "INPROGRESS" | "COMPLETED" | "FAILED"
    indexAttempts?: number
    indexError?: string | null
    indexedAt?: string | null
    chunkCount?: number | null
    createdAt: string
    updatedAt: string
}

interface UploadExampleProps {
    fileInputRef: RefObject<HTMLInputElement | null>;
    parentId: string;
    onUploadComplete?: (file?: UploadedFile) => void;
}

const UploadExample: React.FC<UploadExampleProps> = ({ fileInputRef, parentId, onUploadComplete }) => {
    const [video, setVideo] = useState<File | null>(null)
    const [streamable, setStreamable] = useState(false)
    const [progress, setProgress] = useState(0);
    const [isUploading, setIsUploading] = useState(false);
    const { user } = useUser();

    const abortController = new AbortController();

    const toast = useToast()
    const notifyError = (message: string) => toast(message, { tone: "danger", duration: 5000 })

    const authenticator = async () => {
        try {
            const response = await fetch("/api/upload-auth");
            if (!response.ok) {
                const errorText = await response.text();
                throw new Error(`Request failed with status ${response.status}: ${errorText}`);
            }
            const data = await response.json();
            const { signature, expire, token, publicKey } = data;
            return { signature, expire, token, publicKey };
        } catch (error) {
            console.error("Authentication error:", error);
            throw new Error("Authentication request failed");
        }
    };

    const chooseFile = () => {
        const fileInput = fileInputRef.current;
        if (!fileInput || !fileInput.files || fileInput.files.length === 0) {
            return;
        }

        const file = fileInput.files[0];
        fileInput.value = "";

        if(file.size > 100000000) {
            notifyError("File size exceeds 100MB limit. Please choose a smaller file.");
            return;
        }
        if (isVideo(file.name, file.type)) {
            setStreamable(false)
            setVideo(file)
        } else {
            void handleUpload(file, false)
        }
    }

    const handleUpload = async (file: File, convert: boolean) => {
        setVideo(null)
        setIsUploading(true)
        setProgress(0)
        try {
            const authParams = await authenticator();
            const { signature, expire, token, publicKey } = authParams;

            const uploadResponse = await upload({
                expire,
                token,
                signature,
                publicKey,
                file,
                fileName: file.name,
                onProgress: (event) => {
                    setProgress((event.loaded / event.total) * 100);
                },
                abortSignal: abortController.signal,
            });

            const response = await fetch('/api/upload', {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    imagekit: uploadResponse,
                    userId: user?.id,
                    parentId: parentId
                })
            });
            
            const data = await response.json();
            if (!response.ok) {

                const response2 = await fetch("/api/delete-media", {
                    method: "DELETE",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({
                        originalFileId: uploadResponse.fileId,
                        userId: user?.id
                    })
                });
                if (!response2.ok) {
                    const cleanupData = await response2.json();
                    notifyError(cleanupData.error || "Failed to delete file from ImageKit");
                }
                throw new Error(data.error || "Failed to save file information");
                
            }

            if (convert) {
                try {
                    const conversion = await fetch(`/api/videos/${data.file.id}`, { method: "POST" })
                    const result = await conversion.json()
                    if (!conversion.ok) throw new Error(result.error || "Unable to start conversion")
                    Object.assign(data.file, result)
                    toast("Video uploaded. Streaming conversion queued.", { tone: "success" })
                } catch {
                    notifyError("Video saved. Could not start conversion. Retry from the file menu.")
                }
            }
            onUploadComplete?.(data.file)
        } catch (error) {
            notifyError(error instanceof Error ? error.message : "Upload failed. Please try again.")
            if (error instanceof ImageKitAbortError) {
                console.error("Upload aborted:", error.reason);
            } else if (error instanceof ImageKitInvalidRequestError) {
                console.error("Invalid request:", error.message);
            } else if (error instanceof ImageKitUploadNetworkError) {
                console.error("Network error:", error.message);
            } else if (error instanceof ImageKitServerError) {
                console.error("Server error:", error.message);
            } else {
                console.error("Upload error:", error);
            }
        } finally {
            setIsUploading(false);
        }
    };

    return (
        <div className="flex items-center gap-2">
            <input
                type="file"
                ref={fileInputRef}
                className="hidden"
                onChange={chooseFile}
                accept="video/*,.mkv,.avi,.m4v,image/*,application/pdf,.pdf,.docx,.doc,.txt,.md,.csv,.rtf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown,text/csv,application/rtf"
            />
            <Dialog open={!!video} onOpenChange={open => { if (!open) setVideo(null) }}>
                <DialogContent>
                    <DialogHeader className="min-w-0">
                        <DialogTitle>Upload video</DialogTitle>
                        <DialogDescription className="truncate">{video?.name}</DialogDescription>
                    </DialogHeader>
                    <label className="card-chai flex cursor-pointer items-start gap-3 p-4">
                        <input type="checkbox" checked={streamable} onChange={event => setStreamable(event.target.checked)}
                            className="mt-1 size-4 shrink-0 accent-foreground" />
                        <span>
                            <span className="block font-montserrat text-sm font-semibold">Make this streamable</span>
                            <span className="mt-1 block text-sm text-muted-foreground">
                                Create an HLS stream in the background. Your original video stays available.
                            </span>
                        </span>
                    </label>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setVideo(null)}>Cancel</Button>
                        <Button onClick={() => video && void handleUpload(video, streamable)}>Upload video</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
            <Button
                variant="solid"
                iconRight={null}
                aria-busy={isUploading}
                className="w-full touch-manipulation sm:w-auto"
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploading}
            >
                {isUploading ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
                <span className="tabular-nums">{isUploading ? `Uploading ${Math.round(progress)}%` : "Upload"}</span>
            </Button>
        </div>
    );
};

export default UploadExample;