import { Button } from '@ui-sdk/react/button';
import { ArrowUpRight, ChevronRight, Download } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useUi } from '@/i18n/LanguageProvider';
import { REPOSITORY_URL } from '@/platform/paths';
import { checkForUpdates, currentRelease, type Build } from '@/platform/release';
import { Brand } from '../Controls';
import { MenuDialog } from '../MenuDialog';
import './release.css';

function UpdateCheck({ installer }: { installer: string }) {
  const { t } = useUi();
  const request = useRef<AbortController | null>(null);
  const [status, setStatus] = useState<'checking' | 'current' | 'failed' | { version: string }>();
  useEffect(() => () => request.current?.abort(), []);

  async function check() {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setStatus('checking');
    try {
      const version = await checkForUpdates(controller.signal);
      if (!controller.signal.aborted) setStatus(version ? { version } : 'current');
    } catch {
      if (!controller.signal.aborted) setStatus('failed');
    } finally {
      request.current = null;
    }
  }

  return (
    <div className="tf-update">
      <Button className="tf-secondary" onClick={check} aria-disabled={status === 'checking'}>
        {t('release.check')}
      </Button>
      <output>
        {typeof status === 'object' ? (
          <a
            href={REPOSITORY_URL + '/releases/download/v' + status.version + '/' + installer}
            download={installer}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t('release.download', { version: status.version })} <Download size={15} />
          </a>
        ) : (
          status && t(`release.${status}`)
        )}
      </output>
    </div>
  );
}

export function ReleaseMenu({ build = import.meta.env.TAILFIN_BUILD }: { build?: Build }) {
  const { t } = useUi();
  const [open, setOpen] = useState(false);
  const { installer, version, revision, highlights, upcoming } = currentRelease(build);
  return (
    <>
      <Button
        className="tf-release-trigger"
        aria-label={t('release.title') + ' · ' + version + revision}
        title={t('release.title')}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <Brand>
          <span className="tf-version">
            <span>
              {version}
              <span>{revision}</span>
            </span>
            <span>{t('release.title')}</span>
            <ChevronRight size={13} />
          </span>
        </Brand>
      </Button>
      {open && (
        <MenuDialog name="tf-release" title={t('release.title')} dismiss={() => setOpen(false)}>
          <img src={import.meta.env.BASE_URL + 'tailfin-flight.jpg'} alt="" />
          <p>
            Tailfin{' '}
            <span>
              {version}
              {revision}
            </span>
            {upcoming && <> · {t('release.upcoming')}</>}
          </p>
          {highlights.length > 0 && (
            <ul lang="en">
              {highlights.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          )}
          {installer && <UpdateCheck installer={installer} />}
          <footer>
            <a
              href={REPOSITORY_URL + '/blob/main/CHANGELOG.md'}
              target="_blank"
              rel="noopener noreferrer"
            >
              {t('release.history')} <ArrowUpRight size={14} />
            </a>
            {installer && (
              <a href="/licenses.txt" target="_blank" rel="noopener noreferrer">
                {t('release.licenses')} <ArrowUpRight size={14} />
              </a>
            )}
          </footer>
        </MenuDialog>
      )}
    </>
  );
}
