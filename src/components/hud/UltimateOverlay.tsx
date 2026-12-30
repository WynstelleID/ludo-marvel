import { AnimatePresence, motion } from 'framer-motion';
import { FACTIONS } from '../../config/factions';
import { useReducedMotion } from '../../hooks/useMediaQuery';
import { useGameStore } from '../../stores/gameStore';

const CUTSCENE_TITLE: Record<string, string> = {
  doom: 'KNEEL BEFORE DOOM!',
  scarlet: 'TWISTING HEX',
  sentry: 'SHADOW OF THE VOID',
  thor: 'THOU SHALT NOT PASS!',
  strange: 'MIRROR DIMENSION',
  blackpanther: 'WAKANDA FOREVER',
  ghostrider: 'SPIRIT STORM',
  storm: 'EYE OF THE STORM',
};

const CUTSCENE_SUBTITLE: Record<string, string> = {
  doom: 'The sovereign of Latveria commands the board.',
  scarlet: 'Reality twists at her fingertips.',
  thor: 'The storm answers the Thunder God.',
  sentry: 'The golden guardian becomes the darkness between stars.',
  strange: 'The Sorcerer Supreme bends space itself.',
  blackpanther: 'Wakanda rises with the King.',
  ghostrider: 'Hellfire answers the Spirit of Vengeance.',
  storm: 'The skies bow to the Weather Goddess.',
};

function sentrySubtitle(phase: 'cast' | 'impact' | 'restore'): string {
  if (phase === 'impact') return 'Dark cosmic energy consumes the chosen token.';
  if (phase === 'restore') return 'The Void recedes — the golden guardian returns.';
  return 'The golden guardian transforms into The Void.';
}

export function UltimateOverlay() {
  const cutscene = useGameStore((state) => state.cutscene);
  const reducedMotion = useReducedMotion();

  const faction = cutscene ? FACTIONS[cutscene.factionId] : null;
  const palette = faction?.palette ?? null;
  const isSentry = cutscene?.factionId === 'sentry';
  const cosmic = isSentry && cutscene?.phase !== 'restore';

  return (
    <AnimatePresence>
      {cutscene && faction && palette ? (
        <motion.div
          key={cutscene.id}
          className="pointer-events-auto fixed inset-0 z-[75] flex items-end justify-center overflow-hidden px-4 pb-[8vh] sm:pb-[10vh]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reducedMotion ? 0.01 : 0.35 }}
          role="dialog"
          aria-modal="true"
          aria-label={`Ultimate cutscene: ${cutscene.name}`}
        >
          <div
            className="absolute inset-0"
            style={{
              background: cosmic
                ? 'radial-gradient(ellipse at 50% 42%, transparent 38%, rgba(46, 16, 101, 0.32) 72%, rgba(3, 2, 10, 0.9) 100%)'
                : `radial-gradient(ellipse at 50% 42%, transparent 38%, ${palette.dark}66 72%, rgba(1, 2, 7, 0.9) 100%)`,
            }}
          />
          <motion.div
            className="absolute inset-x-0 top-0 h-1/3"
            style={{
              background: cosmic
                ? 'linear-gradient(180deg, rgba(2,2,10,0.72), transparent)'
                : `linear-gradient(180deg, ${palette.dark}dd, transparent)`,
            }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.5 }}
          />
          <motion.div
            className="absolute inset-x-0 bottom-0 h-[46%]"
            style={{
              background: cosmic
                ? 'linear-gradient(0deg, rgba(2,2,10,0.95), rgba(4,3,12,0.6) 55%, transparent)'
                : 'linear-gradient(0deg, rgba(2,4,10,0.95), rgba(3,5,10,0.56) 55%, transparent)',
            }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.5 }}
          />

          <div className="relative z-10 flex w-full max-w-4xl flex-col items-center text-center">
            <motion.div
              className="mb-4 text-[10px] font-black uppercase tracking-[0.38em] sm:text-xs"
              style={{ color: cosmic ? '#c4b5fd' : palette.accent }}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: reducedMotion ? 0 : 0.25, duration: 0.45 }}
            >
              {cutscene.factionId === 'sentry' && cutscene.phase !== 'restore'
                ? 'The Void awakens'
                : `${faction.name} · Ultimate`}
            </motion.div>
            <motion.h1
              className="max-w-[92vw] text-balance text-3xl font-black uppercase leading-[0.95] tracking-tight sm:text-5xl lg:text-6xl"
              style={{
                color: cosmic ? '#ede9fe' : '#ffffff',
                textShadow: cosmic
                  ? '0 0 46px rgba(139,92,246,0.85), 0 4px 0 rgba(20,4,48,0.9)'
                  : `0 0 40px ${palette.glow}, 0 4px 0 ${palette.dark}`,
              }}
              initial={
                reducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, scale: 0.72, letterSpacing: '0.12em' }
              }
              animate={{ opacity: 1, scale: 1, letterSpacing: '-0.02em' }}
              transition={{
                delay: reducedMotion ? 0 : 0.45,
                duration: reducedMotion ? 0.01 : 0.52,
                ease: [0.16, 1, 0.3, 1],
              }}
            >
              {CUTSCENE_TITLE[cutscene.factionId] ?? cutscene.name}
            </motion.h1>
            <motion.p
              className="mt-4 max-w-xl text-xs font-semibold leading-relaxed text-slate-200/85 sm:text-sm"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: reducedMotion ? 0 : 0.85, duration: 0.45 }}
            >
              {isSentry
                ? sentrySubtitle(cutscene.phase)
                : CUTSCENE_SUBTITLE[cutscene.factionId]}
            </motion.p>
            <motion.div
              className="mt-7 h-[2px] w-40 rounded-full sm:w-56"
              style={{
                background: cosmic
                  ? 'linear-gradient(90deg, transparent, #a78bfa, transparent)'
                  : `linear-gradient(90deg, transparent, ${palette.accent}, transparent)`,
              }}
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ delay: reducedMotion ? 0 : 1.0, duration: 0.6 }}
            />
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
