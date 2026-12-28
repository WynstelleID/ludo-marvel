import { motion } from 'framer-motion';
import { useAutoPlay } from '../../hooks/useAutoPlay';
import { useComputerTurn } from '../../hooks/useComputerTurn';
import { useReducedMotion } from '../../hooks/useMediaQuery';
import { GameOverModal } from './GameOverModal';
import { GameHud } from '../hud/GameHud';
import { PauseMenu } from '../ui/PauseMenu';

export function GameShell() {
  const reducedMotion = useReducedMotion();
  useComputerTurn();
  useAutoPlay();

  return (
    <motion.main
      className="pointer-events-none fixed inset-0 z-20"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: reducedMotion ? 0.01 : 0.32 }}
      aria-label="Game"
    >
      <GameHud />
      <PauseMenu />
      <GameOverModal />
    </motion.main>
  );
}
