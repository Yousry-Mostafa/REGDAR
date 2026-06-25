'use client';

import { useEffect, useState } from 'react';
import { useDocument } from '@/hooks/use-documents';
import { useParams, useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import LoadingSpinner from '@/components/shared/loading-spinner';
import { ArrowLeft, Download, XCircle, CheckCircle2, RefreshCw } from 'lucide-react';
import { formatBytes, formatDate } from '@/lib/utils';
import Link from 'next/link';

export default function DocumentDetailPage() {
  const router = useRouter();
  const { id } = useParams() as { id: string };
  const [shouldPoll, setShouldPoll] = useState<boolean>(true);

  const { data: document, isLoading, refetch } = useDocument(id, {
    enabled: !!id,
  });

  const extractionStatus = document?.extractionStatus;

  useEffect(() => {
    if (!shouldPoll) return;

    if (extractionStatus === 'completed' || extractionStatus === 'failed') {
      setShouldPoll(false);
      return;
    }

    const interval = setInterval(() => {
      refetch();
    }, 3000);

    return () => clearInterval(interval);
  }, [extractionStatus, shouldPoll, refetch]);

  if (isLoading) {
    return <LoadingSpinner size="lg" />;
  }

  if (!document) {
    return (
      <div className="text-center p-8 border border-border rounded-lg bg-card max-w-md mx-auto my-12">
        <XCircle className="w-12 h-12 text-danger mx-auto mb-4" />
        <h3 className="text-lg font-bold text-foreground mb-2">
          Document not found
        </h3>
        <p className="text-sm text-muted mb-6">
          The document you are looking for does not exist or has been deleted.
        </p>
        <Link href="/documents">
          <Button variant="outline">Back to Documents</Button>
        </Link>
      </div>
    );
  }

  const previewText = document.contentText
    ? document.contentText.slice(0, 500) +
      (document.contentText.length > 500 ? '...' : '')
    : '';

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/documents"
          className="inline-flex items-center text-sm text-muted hover:text-foreground mb-4 transition font-medium"
        >
          <ArrowLeft className="w-4 h-4 mr-2" /> Back to Documents
        </Link>
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight truncate max-w-xl">
              {document.name}
            </h1>
            <p className="text-muted text-sm mt-1 capitalize font-medium">
              {document.type} • {formatBytes(document.fileSize)} • Uploaded{' '}
              {formatDate(document.createdAt)}
            </p>
          </div>
          {document.presignedReadUrl && (
            <a
              href={document.presignedReadUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Button variant="outline" className="inline-flex items-center">
                <Download className="w-4 h-4 mr-2" /> Download Original File
              </Button>
            </a>
          )}
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        <Card className="bg-card md:col-span-1 border border-border h-fit">
          <CardHeader>
            <CardTitle>Extraction Status</CardTitle>
            <CardDescription>Document text parsing telemetry</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="flex items-center space-x-3">
              {extractionStatus === 'completed' && (
                <CheckCircle2 className="w-10 h-10 text-success shrink-0" />
              )}
              {extractionStatus === 'failed' && (
                <XCircle className="w-10 h-10 text-danger shrink-0" />
              )}
              {(extractionStatus === 'pending' ||
                extractionStatus === 'processing') && (
                <RefreshCw className="w-10 h-10 text-warning animate-spin shrink-0" />
              )}
              <div>
                <p className="text-sm font-semibold capitalize text-foreground">
                  {extractionStatus === 'processing'
                    ? 'Extracting Text...'
                    : extractionStatus}
                </p>
                <p className="text-xs text-muted mt-0.5">
                  {extractionStatus === 'completed' &&
                    'Ready for compliance mapping'}
                  {extractionStatus === 'failed' &&
                    'Error parsing document content'}
                  {(extractionStatus === 'pending' ||
                    extractionStatus === 'processing') &&
                    'Parsing paragraphs and tables...'}
                </p>
              </div>
            </div>

            <div className="border-t border-border pt-4 space-y-3">
              <div className="flex justify-between text-xs font-semibold">
                <span className="text-muted">Mime Type</span>
                <span className="text-foreground font-mono">
                  {document.mimeType}
                </span>
              </div>
              <div className="flex justify-between text-xs font-semibold">
                <span className="text-muted">S3 Storage Path</span>
                <span
                  className="text-foreground truncate max-w-[160px]"
                  title={document.s3Key}
                >
                  {document.s3Key}
                </span>
              </div>
              {document.lastReviewedAt && (
                <div className="flex justify-between text-xs font-semibold">
                  <span className="text-muted">Last Reviewed</span>
                  <span className="text-foreground">
                    {formatDate(document.lastReviewedAt)}
                  </span>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card md:col-span-2 border border-border">
          <CardHeader>
            <CardTitle>Extracted Content Preview</CardTitle>
            <CardDescription>
              {extractionStatus === 'completed'
                ? 'Previewing first 500 characters of extracted text'
                : 'Content will appear once parsing completes'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {extractionStatus === 'completed' ? (
              <div className="bg-slate-950/40 border border-border rounded-lg p-5 font-mono text-xs text-slate-300 leading-relaxed whitespace-pre-wrap select-all">
                {previewText || 'No text extracted from this file.'}
              </div>
            ) : extractionStatus === 'failed' ? (
              <div className="flex flex-col items-center justify-center p-8 border border-dashed border-red-500/20 bg-red-950/5 rounded-lg text-center">
                <XCircle className="w-8 h-8 text-danger mb-2" />
                <p className="text-sm font-semibold text-foreground">
                  Extraction Failed
                </p>
                <p className="text-xs text-muted mt-1">
                  We encountered an issue reading this document. Please check
                  that the PDF/DOCX is not corrupt or password-protected and
                  upload again.
                </p>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center p-12 text-center border border-dashed border-border rounded-lg">
                <RefreshCw className="w-8 h-8 text-accent animate-spin mb-3" />
                <p className="text-sm font-semibold text-foreground">
                  Processing document text...
                </p>
                <p className="text-xs text-muted mt-1">
                  This usually takes less than 30 seconds. This view will update
                  automatically.
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
