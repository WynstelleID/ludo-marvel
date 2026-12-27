import { AnimatePresence, motion } from 'framer-motion';
import { FACTIONS } from '../../config/factions';
import { useReducedMotion } from '../../hooks/useMediaQuery';
import { useGameStore } from '../../stores/gameStore';
import { FactionSigil } from '../ui/Icons';

export function Notifications() {
  const notifications = useGameStore((state) => state.notifications);
  const cutscene = useGameStore((state) => state.cutscene);
  const reducedMotion = useReducedMotion();
  const visible = cutscene ? [] : notifications.slice(-3);

  return (
    <div
      className="pointer-events-none fixed left-1/2 top-[calc(env(safe-area-inset-top)+11.8rem)] z-30 flex w-[min(92vw,390px)] -translate-x-1/2 flex-col items-center gap-1.5 lg:top-[6.6rem]"
      aria-live="polite"
      aria-atomic="false"
    >
      <AnimatePresence initial={false}>
        {visible.map((notification) => {
          const faction = notification.factionId
            ? FACTIONS[notification.factionId]
            : null;
          const accent =
            notification.tone === 'danger'
              ? '#ff7088'
              : notification.tone === 'success'
                ? '#7ff0b2'
                : (faction?.palette.accent ?? '#8ab4ff');
          return (
            <motion.div
              key={notification.id}
              layout={!reducedMotion}
              initial={
                reducedMotion ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.97 }
              }
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -5, scale: 0.98 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="glass-panel-soft flex max-w-full items-start gap-2 rounded-2xl border px-3 py-2"
              style={{
                borderColor: `${accent}44`,
                boxShadow: `0 12px 28px rgba(0,0,0,0.35), 0 0 24px -16px ${accent}`,
                background:
                  'linear-gradient(150deg, rgba(10, 17, 32, 0.86), rgba(4, 7, 14, 0.88))',
              }}
            >
              {faction ? (
                <FactionSigil
                  factionId={faction.id}
                  className="mt-0.5 h-4 w-4 flex-none"
                />
              ) : (
                <span
                  className="mt-1.5 h-1.5 w-1.5 flex-none rounded-full"
                  style={{ background: accent }}
                />
              )}
              <span
                className="line-clamp-2 text-[11px] font-semibold leading-snug text-slate-100/95"
                style={
                  faction && notification.tone !== 'danger'
                    ? { color: '#eef3ff' }
                    : undefined
                }
              >
                {notification.text}
              </span>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
