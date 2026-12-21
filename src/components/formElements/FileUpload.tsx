import { useFirebaseStorage } from '@ugrc/utah-design-system/contexts/FirebaseStorageProvider';
import { clsx } from 'clsx';
import { deleteObject, getDownloadURL, ref, type StorageReference, uploadBytesResumable } from 'firebase/storage';
import { type ChangeEvent, type MouseEventHandler, type ReactNode, useEffect, useRef, useState } from 'react';
import { Button } from './Buttons.tsx';

type ContentType = {
  name: string;
  value: string;
};

type FileUploadProps = {
  contentTypes?: readonly ContentType[];
  defaultFileName?: string;
  id?: string;
  maxFileSize?: number;
  onChange?: (value?: string) => void;
  path: string;
  value?: string;
};

const validateContentTypes = (contentType: string, contentTypes: readonly ContentType[] = []): [boolean, string] => {
  const found = contentTypes.find((meta) => contentType === meta.value.toLowerCase());

  if (found) {
    return [true, ''];
  }

  const types = contentTypes.map((meta) => meta.name).join(', ');

  return [false, `You can only upload ${types} here.`];
};

const validateSize = (actualSize: number, megabytes: number) => {
  return actualSize > megabytes * 1024 * 1024;
};

const FileUpload = ({ id, defaultFileName, path, contentTypes, maxFileSize, value, onChange }: FileUploadProps) => {
  const fileSizeLimit = maxFileSize ?? 10;
  const { storage } = useFirebaseStorage();
  const uploadReference = useRef<StorageReference | undefined>(undefined);
  const [fileUrl, setFileUrl] = useState('');
  const [uploadPercent, setUploadPercent] = useState<number | undefined>();
  const [uploadError, setUploadError] = useState<string | undefined>();

  useEffect(() => {
    if (value) {
      uploadReference.current = ref(storage, value);
      getDownloadURL(uploadReference.current).then(setFileUrl);
    }
  }, [storage, value]);

  const uploadFile = async (event: ChangeEvent<HTMLInputElement>) => {
    setUploadError(undefined);
    const fileToUpload = event.target.files?.[0];
    if (!fileToUpload) {
      return;
    }

    let fileName = fileToUpload.name;

    const [hasValidType, errorMessage] = validateContentTypes(fileToUpload.type, contentTypes);
    if (!hasValidType) {
      setUploadError(errorMessage);
      return;
    }

    if (defaultFileName) {
      const ext = fileName.split('.').pop();
      fileName = `${defaultFileName}.${ext}`;
    }

    uploadReference.current = ref(storage, `${path}/${fileName}`);

    const uploadTask = uploadBytesResumable(uploadReference.current, fileToUpload);

    uploadTask?.on(
      'state_changed',
      ({ bytesTransferred, totalBytes }) => {
        let percent = 0;
        if (bytesTransferred > 0) {
          percent = Math.round(100 * (bytesTransferred / totalBytes));
        }

        setUploadPercent(percent);
      },
      () => {
        setUploadPercent(undefined);
        try {
          if (validateSize(uploadTask.snapshot.totalBytes, fileSizeLimit)) {
            setUploadError(
              `You can only upload files up to ${fileSizeLimit}MB. You tried ${(
                uploadTask.snapshot.totalBytes /
                1024 /
                1024
              ).toFixed(2)}MB.`,
            );
          } else {
            setUploadError('Permission denied. Check your login status and try again.');
          }
        } catch {
          setUploadError('Permission denied. Check your login status and try again.');
        }
      },
      async () => {
        const uploadedReference = uploadReference.current;
        if (!uploadedReference) {
          return;
        }

        onChange?.(uploadedReference.fullPath);
        setUploadPercent(undefined);

        const url = await getDownloadURL(uploadedReference);

        setFileUrl(url);
      },
    );
  };

  return fileUrl ? (
    <>
      <input type="hidden" id={id || defaultFileName} name={defaultFileName} value={value || ''} readOnly />
      <ObjectPreview url={fileUrl}>
        <Attachment
          onClick={async () => {
            if (!uploadReference.current) {
              return;
            }

            await deleteObject(uploadReference.current);
            onChange?.();
            setFileUrl('');
          }}
        />
      </ObjectPreview>
    </>
  ) : (
    <div className="relative">
      <input
        type="file"
        name={defaultFileName}
        id={id || defaultFileName}
        onChange={uploadFile}
        className="w-max text-center text-sm text-slate-400 file:flex file:min-h-8 file:cursor-pointer file:rounded-full file:border-2 file:border-solid file:border-sky-600 file:bg-sky-500 file:px-7 file:py-1 file:text-sm file:font-semibold file:text-white file:transition-all file:duration-200 file:ease-in-out hover:file:bg-sky-600 file:focus:border-sky-500 file:focus:ring-2 file:focus:ring-sky-600/50 file:focus:outline-hidden file:active:bg-sky-700 file:disabled:cursor-not-allowed file:disabled:opacity-50"
      />
      {uploadPercent !== undefined && (
        <span
          className={clsx('absolute right-10 text-4xl font-bold', {
            'text-sky-900': uploadPercent <= 16,
            'text-sky-800': uploadPercent > 16 && uploadPercent <= 32,
            'text-sky-700': uploadPercent > 32 && uploadPercent <= 48,
            'text-sky-600': uploadPercent > 48 && uploadPercent <= 64,
            'text-sky-500': uploadPercent > 64 && uploadPercent <= 80,
            'text-sky-400': uploadPercent > 80 && uploadPercent <= 90,
            'text-sky-300': uploadPercent > 90,
          })}
        >
          {uploadPercent}%
        </span>
      )}
      {uploadError && (
        <p className="m-auto w-4/5 rounded-sm bg-sky-700 px-2 py-1 text-center text-sm font-semibold text-white shadow-sm">
          {uploadError}
        </p>
      )}
    </div>
  );
};

type ObjectPreviewProps = {
  children?: ReactNode;
  url: string;
};

export const ObjectPreview = ({ url, children }: ObjectPreviewProps) => {
  return (
    <div className="flex w-full flex-col rounded-sm border border-slate-400 bg-slate-50 text-slate-400 shadow-sm">
      {url.search(/\.pdf\?/i) > -1 ? (
        <object className="self-center" data={url} type="application/pdf" width="300" height="375">
          PDF preview
        </object>
      ) : (
        <img src={url} alt="upload preview" className="m-2 max-w-75 self-center rounded-t" />
      )}

      <span className="flex flex-1 justify-center rounded-b border-t bg-white p-2 text-sm italic select-none">
        {children}
      </span>
    </div>
  );
};

type AttachmentProps = {
  onClick?: MouseEventHandler<HTMLButtonElement>;
};

export const Attachment = ({ onClick }: AttachmentProps) => (
  <div className="flex justify-between">
    <Button style="secondary" onClick={onClick}>
      Remove
    </Button>
  </div>
);

export default FileUpload;
