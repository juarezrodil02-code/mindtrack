import { useRef, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Paperclip, Upload, X, FileText, Image, Film, Archive, Loader2, Download } from 'lucide-react'
import {
  fetchTaskAttachments,
  uploadTaskAttachment,
  deleteTaskAttachment,
  getAttachmentUrl,
} from '@/lib/api'

const MAX_SIZE_MB = 20
const MAX_SIZE_BYTES = MAX_SIZE_MB * 1024 * 1024
const ACCEPTED = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain',
  'text/csv',
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
  'video/mp4',
  'video/webm',
  'application/zip',
  'application/x-zip-compressed',
]

function fileIcon(mime: string) {
  if (mime.startsWith('image/')) return <Image size={15} />
  if (mime.startsWith('video/')) return <Film size={15} />
  if (mime.includes('zip')) return <Archive size={15} />
  return <FileText size={15} />
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

interface Props {
  taskId: string | undefined   // undefined = new task (not yet saved)
  pendingFiles: File[]
  onPendingChange: (files: File[]) => void
}

export function TaskAttachments({ taskId, pendingFiles, onPendingChange }: Props) {
  const qc = useQueryClient()
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragOver, setDragOver] = useState(false)
  const [localError, setLocalError] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  // Fetch saved attachments (only when editing an existing task)
  const { data: attachments = [], isLoading } = useQuery({
    queryKey: ['task-attachments', taskId],
    queryFn: () => fetchTaskAttachments(taskId!),
    enabled: !!taskId,
  })

  const uploadMutation = useMutation({
    mutationFn: (file: File) => uploadTaskAttachment(taskId!, file),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['task-attachments', taskId] }),
    onError: (err: any) => setLocalError(err?.message ?? 'Upload failed'),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteTaskAttachment(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['task-attachments', taskId] }),
    onError: (err: any) => setLocalError(err?.message ?? 'Delete failed'),
  })

  function validateFile(file: File): string | null {
    if (file.size > MAX_SIZE_BYTES) return `"${file.name}" exceeds ${MAX_SIZE_MB} MB limit.`
    if (!ACCEPTED.includes(file.type) && file.type !== '') return `"${file.name}" is not a supported file type.`
    return null
  }

  function handleFiles(files: FileList | File[]) {
    setLocalError(null)
    const arr = Array.from(files)
    const errors: string[] = []
    const valid: File[] = []
    for (const f of arr) {
      const err = validateFile(f)
      if (err) errors.push(err)
      else valid.push(f)
    }
    if (errors.length) setLocalError(errors.join(' '))
    if (!valid.length) return

    if (taskId) {
      // existing task — upload immediately
      valid.forEach(f => uploadMutation.mutate(f))
    } else {
      // new task — queue for upload after creation
      onPendingChange([...pendingFiles, ...valid])
    }
  }

  function removePending(index: number) {
    onPendingChange(pendingFiles.filter((_, i) => i !== index))
  }

  async function handleDelete(id: string) {
    setDeletingId(id)
    await deleteMutation.mutateAsync(id)
    setDeletingId(null)
  }

  async function handleDownload(storagePath: string, fileName: string) {
    try {
      const url = await getAttachmentUrl(storagePath)
      const a = document.createElement('a')
      a.href = url
      a.download = fileName
      a.target = '_blank'
      a.rel = 'noopener noreferrer'
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
    } catch (e: any) {
      setLocalError(e?.message ?? 'Could not open file')
    }
  }

  const isUploading = uploadMutation.isPending

  return (
    <div className="attachment-section">
      <div className="attachment-label">
        <Paperclip size={14} />
        <span>Attachments</span>
        <span className="attachment-hint">PDF, Word, Excel, images, ZIP · max {MAX_SIZE_MB} MB</span>
      </div>

      {/* Drop zone */}
      <div
        className={`attachment-dropzone${dragOver ? ' attachment-dropzone--over' : ''}`}
        onClick={() => inputRef.current?.click()}
        onDragOver={e => { e.preventDefault(); setDragOver(true) }}
        onDragLeave={() => setDragOver(false)}
        onDrop={e => { e.preventDefault(); setDragOver(false); handleFiles(e.dataTransfer.files) }}
        role="button"
        tabIndex={0}
        aria-label="Upload file"
        onKeyDown={e => e.key === 'Enter' && inputRef.current?.click()}
      >
        {isUploading
          ? <Loader2 size={16} className="attachment-spinner" />
          : <Upload size={16} />}
        <span>{isUploading ? 'Uploading…' : 'Click or drag & drop files here'}</span>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={ACCEPTED.join(',')}
          style={{ display: 'none' }}
          onChange={e => { if (e.target.files) handleFiles(e.target.files); e.target.value = '' }}
        />
      </div>

      {localError && <p className="form-error attachment-error">{localError}</p>}

      {/* Saved attachments (edit mode) */}
      {isLoading && (
        <div className="attachment-loading">
          <Loader2 size={14} className="attachment-spinner" />
          <span>Loading attachments…</span>
        </div>
      )}

      {attachments.length > 0 && (
        <ul className="attachment-list">
          {attachments.map(att => (
            <li key={att.id} className="attachment-item">
              <span className="attachment-icon">{fileIcon(att.mime_type)}</span>
              <span className="attachment-name" title={att.file_name}>{att.file_name}</span>
              <span className="attachment-size">{formatBytes(att.file_size)}</span>
              <button
                type="button"
                className="attachment-action"
                onClick={() => handleDownload(att.storage_path, att.file_name)}
                title="Download"
                aria-label={`Download ${att.file_name}`}
              >
                <Download size={13} />
              </button>
              <button
                type="button"
                className="attachment-action attachment-action--danger"
                onClick={() => handleDelete(att.id)}
                disabled={deletingId === att.id}
                title="Remove"
                aria-label={`Remove ${att.file_name}`}
              >
                {deletingId === att.id ? <Loader2 size={13} className="attachment-spinner" /> : <X size={13} />}
              </button>
            </li>
          ))}
        </ul>
      )}

      {/* Pending files (new task mode) */}
      {pendingFiles.length > 0 && (
        <ul className="attachment-list">
          {pendingFiles.map((f, i) => (
            <li key={`${f.name}-${i}`} className="attachment-item attachment-item--pending">
              <span className="attachment-icon">{fileIcon(f.type)}</span>
              <span className="attachment-name" title={f.name}>{f.name}</span>
              <span className="attachment-size">{formatBytes(f.size)}</span>
              <span className="attachment-pending-badge">queued</span>
              <button
                type="button"
                className="attachment-action attachment-action--danger"
                onClick={() => removePending(i)}
                title="Remove"
                aria-label={`Remove ${f.name}`}
              >
                <X size={13} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
