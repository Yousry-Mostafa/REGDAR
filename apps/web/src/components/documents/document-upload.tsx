'use client';

import { useState, DragEvent, ChangeEvent } from 'react';
import { useUpload } from '@/hooks/use-upload';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { UploadCloud, X, FileText, CheckCircle2 } from 'lucide-react';
import { DOCUMENT_TYPES } from '@/lib/constants';

interface DocumentUploadProps {
  onClose: () => void;
  onSuccess: () => void;
}

export default function DocumentUpload({
  onClose,
  onSuccess,
}: DocumentUploadProps) {
  const { uploadFile, progress, isUploading, error } = useUpload();
  const [file, setFile] = useState<File | null>(null);
  const [docType, setDocType] = useState<string>('policy');
  const [isDragActive, setIsDragActive] = useState<boolean>(false);
  const [uploadSuccess, setUploadSuccess] = useState<boolean>(false);

  const handleDrag = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setIsDragActive(true);
    } else if (e.type === 'dragleave') {
      setIsDragActive(false);
    }
  };

  const validateFile = (selectedFile: File): boolean => {
    const allowedTypes = [
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ];
    if (!allowedTypes.includes(selectedFile.type)) {
      alert('Only PDF and DOCX files are allowed.');
      return false;
    }
    if (selectedFile.size > 10 * 1024 * 1024) {
      alert('File size exceeds the 10MB limit.');
      return false;
    }
    return true;
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const droppedFile = e.dataTransfer.files[0];
      if (validateFile(droppedFile)) {
        setFile(droppedFile);
      }
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const selectedFile = e.target.files[0];
      if (validateFile(selectedFile)) {
        setFile(selectedFile);
      }
    }
  };

  const handleUpload = async () => {
    if (!file) return;
    try {
      await uploadFile(file, docType as any);
      setUploadSuccess(true);
      setTimeout(() => {
        onSuccess();
        onClose();
      }, 1500);
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
      <div className="relative w-full max-w-lg bg-card border border-border rounded-lg shadow-xl p-6 overflow-hidden">
        <button
          onClick={onClose}
          disabled={isUploading}
          className="absolute top-4 right-4 text-muted hover:text-foreground transition"
        >
          <X className="w-5 h-5" />
        </button>

        <h3 className="text-xl font-bold mb-2">Upload Internal Document</h3>
        <p className="text-sm text-muted mb-6">
          Upload PDF or DOCX file under 10MB. We will automatically parse text
          content.
        </p>

        {uploadSuccess ? (
          <div className="flex flex-col items-center justify-center py-12 text-center space-y-4">
            <CheckCircle2 className="w-16 h-16 text-success animate-bounce" />
            <h4 className="text-lg font-bold text-foreground">
              Upload Complete!
            </h4>
            <p className="text-xs text-muted">
              Document registered, initiating text extraction...
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            <div>
              <label className="block text-xs font-semibold text-muted uppercase tracking-wider mb-2">
                Document Type
              </label>
              <select
                value={docType}
                onChange={(e) => setDocType(e.target.value)}
                disabled={isUploading}
                className="w-full bg-slate-900 border border-border rounded-md px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-accent"
              >
                {DOCUMENT_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            {!file ? (
              <div
                onDragEnter={handleDrag}
                onDragOver={handleDrag}
                onDragLeave={handleDrag}
                onDrop={handleDrop}
                className={`flex flex-col items-center justify-center border-2 border-dashed rounded-lg p-10 text-center cursor-pointer transition ${
                  isDragActive
                    ? 'border-accent bg-accent/5'
                    : 'border-border bg-slate-950/20 hover:border-slate-700'
                }`}
                onClick={() => document.getElementById('file-input')?.click()}
              >
                <input
                  id="file-input"
                  type="file"
                  accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <UploadCloud className="w-12 h-12 text-muted mb-4" />
                <p className="text-sm font-semibold text-foreground">
                  Drag and drop your file here, or{' '}
                  <span className="text-accent hover:text-accent-dark">
                    browse
                  </span>
                </p>
                <p className="text-xs text-muted mt-2">PDF, DOCX up to 10MB</p>
              </div>
            ) : (
              <div className="flex items-center justify-between p-4 bg-slate-950/20 rounded-lg border border-border">
                <div className="flex items-center space-x-3 truncate">
                  <FileText className="w-10 h-10 text-accent shrink-0" />
                  <div className="truncate">
                    <p className="font-semibold text-sm text-foreground truncate">
                      {file.name}
                    </p>
                    <p className="text-xs text-muted">
                      {(file.size / 1024 / 1024).toFixed(2)} MB
                    </p>
                  </div>
                </div>
                {!isUploading && (
                  <button
                    onClick={() => setFile(null)}
                    className="text-danger hover:text-red-400 transition text-xs font-semibold"
                  >
                    Remove
                  </button>
                )}
              </div>
            )}

            {isUploading && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-medium">
                  <span className="text-muted">Uploading directly to S3...</span>
                  <span className="text-accent">{progress}%</span>
                </div>
                <Progress value={progress} />
              </div>
            )}

            {error && (
              <p className="text-xs font-medium text-danger border border-danger/10 bg-danger/5 p-3 rounded">
                {error}
              </p>
            )}

            <div className="flex justify-end space-x-3 pt-2">
              <Button
                variant="outline"
                onClick={onClose}
                disabled={isUploading}
                type="button"
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                onClick={handleUpload}
                disabled={!file || isUploading}
                className="min-w-[100px]"
              >
                {isUploading ? 'Uploading...' : 'Upload'}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
