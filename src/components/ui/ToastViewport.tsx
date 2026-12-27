import { AnimatePresence, motion } from 'framer-motion';
import { useReducedMotion } from '../../hooks/useMediaQuery';
import { useGameStore } from '../../stores/gameStore';
import { CloseIcon, InfoIcon } from './Icons';

export function ToastViewport() {
  const toast = useGameStore((state) => state.toast);
  const dismissToast = useGameStore((state) => state.dismissToast);
  const reducedMotion = useReducedMotion();
  const isError = toast?.tone === 'error';

  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[100] flex justify-center px-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
      <AnimatePresence>
        {toast ? (
          <motion.div
            key={toast.id}
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -14, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -10, scale: 0.97 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            role={isError ? 'alert' : 'status'}
            aria-live={isError ? 'assertive' : 'polite'}
            className="glass-panel pointer-events-auto flex max-w-[min(92vw,460px)] items-center gap-2.5 rounded-2xl border px-3.5 py-2.5"
            style={{
              borderColor: isError
                ? 'rgba(255, 112, 136, 0.45)'
                : toast.tone === 'success'
                  ? 'rgba(111, 240, 178, 0.35)'
                  : 'rgba(125, 167, 255, 0.35)',
              boxShadow: isError
                ? '0 16px 38px rgba(0,0,0,0.5), 0 0 34px -14px rgba(255, 95, 122, 0.7)'
                : '0 16px 38px rgba(0,0,0,0.45)',
            }}
          >
            <InfoIcon
              className={`h-4 w-4 flex-none ${
                isError
                  ? 'text-rose-300'
                  : toast.tone === 'success'
                    ? 'text-emerald-300'
                    : 'text-sky-300'
              }`}
            />
            <span className="text-[12px] font-semibold leading-snug text-slate-100">
              {toast.text}
            </span>
            <button
              type="button"
              className="icon-btn focus-ring ml-1 h-7 w-7 border-white/10"
              aria-label="Dismiss notification"
              onClick={() => dismissToast(toast.id)}
            >
              <CloseIcon className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
