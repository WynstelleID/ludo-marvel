import { usePwaInstall } from '../../hooks/usePwaInstall';
import { InstallIcon } from './Icons';

interface InstallAppButtonProps {
  className?: string;
  label?: string;
}

export function InstallAppButton({
  className = 'btn-secondary focus-ring',
  label = 'Install app',
}: InstallAppButtonProps) {
  const { canInstall, promptInstall } = usePwaInstall();
  if (!canInstall) return null;

  return (
    <button
      type="button"
      className={className}
      onClick={() => {
        void promptInstall();
      }}
    >
      <InstallIcon className="h-[1.15rem] w-[1.15rem]" />
      <span>{label}</span>
    </button>
  );
}
