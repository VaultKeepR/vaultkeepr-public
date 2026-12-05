import { useVault } from "../context/VaultContext";
import { Cloud, HardDrive } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useEffect, useState } from "react";

export function SaveFeedback() {
  const { saveFeedback, clearSaveFeedback } = useVault();
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    if (saveFeedback) {
      setIsVisible(true);
      const timer = setTimeout(() => {
        setIsVisible(false);
        clearSaveFeedback();
      }, 4000);
      return () => clearTimeout(timer);
    }
  }, [saveFeedback, clearSaveFeedback]);

  if (!saveFeedback) return null;

  const Icon = saveFeedback.type === "ipfs" ? Cloud : HardDrive;
  const typeClass =
  saveFeedback.type === "ipfs" ? "save-feedback-ipfs" : "save-feedback-local";

  const textColor =
  saveFeedback.type === "ipfs" ? "var(--vk-accent)" : "var(--vk-text)";

  return (
    <AnimatePresence>
      {isVisible &&
      <motion.div
        className={`save-feedback ${typeClass}`}
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -20 }}
        transition={{ duration: 0.2 }}
        role="status"
        aria-live="polite">
        
          <Icon size={14} strokeWidth={2} style={{ color: textColor }} />
          <span style={{ color: textColor }}>{saveFeedback.message}</span>
        </motion.div>
      }
    </AnimatePresence>);

}