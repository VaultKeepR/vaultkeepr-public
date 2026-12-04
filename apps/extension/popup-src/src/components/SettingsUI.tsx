import type { ReactNode, CSSProperties } from "react";
import { motion } from "framer-motion";




interface ToggleProps {
  on: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}

export function Toggle({ on, onChange, disabled }: ToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      className={"vk-toggle" + (on ? " on" : " off") + (disabled ? " disabled" : "")}
      onClick={() => !disabled && onChange(!on)}>
      
      <motion.div
        className="vk-toggle-knob"
        layout
        transition={{ type: "spring", stiffness: 500, damping: 30 }} />
      
    </button>);

}




interface BadgeProps {
  variant: "green" | "yellow" | "red" | "accent" | "muted" | "blue";
  children: ReactNode;
  style?: CSSProperties;
}

export function Badge({ variant, children, style }: BadgeProps) {
  return <span className={`vk-badge vk-badge-${variant}`} style={style}>{children}</span>;
}




export function SectionTitle({ children }: {children: ReactNode;}) {
  return <div className="vk-section-title">{children}</div>;
}




interface SettingsCardProps {
  children: ReactNode;
  style?: CSSProperties;
  className?: string;
}

export function SettingsCard({ children, style, className }: SettingsCardProps) {
  return (
    <div className={"vk-settings-card" + (className ? ` ${className}` : "")} style={style}>
      {children}
    </div>);

}




interface SettingsRowProps {
  icon?: ReactNode;
  iconBg?: string;
  label: string;
  description?: ReactNode;
  action?: ReactNode;
  children?: ReactNode;
  onClick?: () => void;
  style?: CSSProperties;
  last?: boolean;
}

export function SettingsRow({
  icon,
  iconBg,
  label,
  description,
  action,
  children,
  onClick,
  style,
  last
}: SettingsRowProps) {
  return (
    <div
      className={"vk-settings-row" + (last ? " last" : "") + (onClick ? " clickable" : "")}
      style={style}
      onClick={onClick}>
      
      <div className="vk-settings-row-left">
        {icon &&
        <div
          className="vk-settings-row-icon"
          style={iconBg ? { background: iconBg } : undefined}>
          
            {icon}
          </div>
        }
        <div className="vk-settings-row-text">
          <div className="vk-settings-row-label">{label}</div>
          {description && <div className="vk-settings-row-desc">{description}</div>}
        </div>
      </div>
      {action && <div className="vk-settings-row-action">{action}</div>}
      {children}
    </div>);

}