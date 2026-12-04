import { MediTrustApiError, errorMessage } from '@meditrust/shared';
import { ResultBanner } from './Status';

/** Shows any error from the API client the same way everywhere. */
export function ErrorNotice({ error }: { error: unknown }) {
  if (!error) return null;
  const code = error instanceof MediTrustApiError ? error.code : undefined;
  return <ResultBanner tone="bad" title="Something went wrong" detail={errorMessage(error)}>{code && <p className="mt-hint">Code: {code}</p>}</ResultBanner>;
}
