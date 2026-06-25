import { useState } from 'react';
import { useAuth } from '@clerk/nextjs';
import axios from 'axios';
import api from '@/lib/api';

export function useUpload() {
  const { getToken } = useAuth();
  const [progress, setProgress] = useState<number>(0);
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const uploadFile = async (
    file: File,
    type: 'policy' | 'contract' | 'SOP' | 'procedure' | 'other',
  ) => {
    setProgress(0);
    setIsUploading(true);
    setError(null);

    try {
      const token = await getToken();

      const urlRes = await api.post(
        '/documents/upload-url',
        {
          filename: file.name,
          mimeType: file.type,
        },
        {
          headers: { Authorization: `Bearer ${token}` },
        },
      );

      const { documentId, s3Key, uploadUrl } = urlRes.data.data;

      // S3 PUT upload requires custom config without the bearer token
      await axios.put(uploadUrl, file, {
        headers: {
          'Content-Type': file.type,
        },
        onUploadProgress: (progressEvent) => {
          const percentCompleted = Math.round(
            (progressEvent.loaded * 100) / (progressEvent.total || file.size),
          );
          setProgress(percentCompleted);
        },
      });

      const confirmRes = await api.post(
        '/documents/confirm',
        {
          documentId,
          name: file.name,
          type,
          s3Key,
          fileSize: file.size,
          mimeType: file.type,
        },
        {
          headers: { Authorization: `Bearer ${token}` },
        },
      );

      setIsUploading(false);
      return confirmRes.data.data;
    } catch (err: any) {
      setIsUploading(false);
      const errMsg =
        err.response?.data?.error?.message || err.message || 'Upload failed';
      setError(errMsg);
      throw new Error(errMsg);
    }
  };

  return {
    uploadFile,
    progress,
    isUploading,
    error,
  };
}
