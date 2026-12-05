import { useEffect, useRef, type ForwardRefExoticComponent, type HTMLAttributes, type RefAttributes } from "react";

type IconHandle = {
  startAnimation: () => void;
  stopAnimation: () => void;
};

export type IconProps = HTMLAttributes<HTMLSpanElement> & { size?: number };
type RegistryIcon = ForwardRefExoticComponent<IconProps & RefAttributes<IconHandle>>;

export function animatedIcon(Icon: RegistryIcon) {
  function AnimatedIcon({ className, size = 16, ...props }: IconProps) {
    const wrapper = useRef<HTMLSpanElement>(null);
    const icon = useRef<IconHandle>(null);

    useEffect(() => {
      const element = wrapper.current;
      if (!element) return;
      const target = element.closest('button, a, [role="menuitem"], [role="option"]') ?? element;
      const preference = matchMedia("(prefers-reduced-motion: reduce)");
      let hovering = false;
      let focused = false;
      let active = false;
      const sync = () => {
        const next = !preference.matches && (hovering || focused);
        if (next === active) return;
        active = next;
        if (next) icon.current?.startAnimation();
        else icon.current?.stopAnimation();
      };
      const enter = () => { hovering = true; sync(); };
      const leave = () => { hovering = false; sync(); };
      const focus = (event: FocusEvent) => {
        focused = event.target instanceof HTMLElement && event.target.matches(":focus-visible");
        sync();
      };
      const blur = () => { focused = false; sync(); };

      target.addEventListener("mouseenter", enter);
      target.addEventListener("mouseleave", leave);
      target.addEventListener("focusin", focus as EventListener);
      target.addEventListener("focusout", blur);
      preference.addEventListener("change", sync);
      return () => {
        target.removeEventListener("mouseenter", enter);
        target.removeEventListener("mouseleave", leave);
        target.removeEventListener("focusin", focus as EventListener);
        target.removeEventListener("focusout", blur);
        preference.removeEventListener("change", sync);
      };
    }, []);

    return (
      <span ref={wrapper} className={className ? `folddeck-icon ${className}` : "folddeck-icon"} aria-hidden={props["aria-label"] ? undefined : true} {...props}>
        <Icon ref={icon} size={size} />
      </span>
    );
  }
  return AnimatedIcon;
}
