import { HugeiconsIcon } from '@hugeicons/react';
import { File01Icon, Image01Icon, Note01Icon, Pdf01Icon } from '@hugeicons/core-free-icons';

export function fileIcon(mimeType) {
  let icon = File01Icon;
  if (mimeType === 'application/pdf') icon = Pdf01Icon;
  else if (mimeType?.startsWith('image/')) icon = Image01Icon;
  else if (mimeType === 'text/plain') icon = Note01Icon;

  return <HugeiconsIcon icon={icon} size={18} strokeWidth={1.8} className="text-[#00E5A0]" />;
}
