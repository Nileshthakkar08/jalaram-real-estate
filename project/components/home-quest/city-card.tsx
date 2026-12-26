import { forwardRef, type HTMLAttributes, type ReactNode, type Ref } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

type CityCardProps = Omit<HTMLAttributes<HTMLElement>, 'title'> & {
  as?: 'aside' | 'section';
  /** Small line above the title. */
  eyebrow?: ReactNode;
  title?: ReactNode;
  titleId?: string;
  /** Replaces the eyebrow and title, e.g. the property sheet's back button. */
  header?: ReactNode;
  /** Shown above the header, e.g. the property sheet's drag handle. */
  handle?: ReactNode;
  /** Extra header buttons, placed before the close button. */
  tools?: ReactNode;
  onClose?: () => void;
  closeLabel?: string;
  closeRef?: Ref<HTMLButtonElement>;
  /** Actions pinned to the bottom of the card. */
  footer?: ReactNode;
  footerClassName?: string;
  children?: ReactNode;
};

/**
 * The panel that rises over the 3D city (area, property, matches, quest and the rest). The header
 * (title and close button) and the footer (actions) stay in place; only the body scrolls, and a
 * scroll that reaches the end of the body does not carry on to the page behind it.
 */
export const CityCard = forwardRef<HTMLElement, CityCardProps>(function CityCard(
  { as: Tag = 'aside', className, eyebrow, title, titleId, header, handle, tools, onClose, closeLabel = 'Close', closeRef, footer, footerClassName, children, ...rest },
  ref,
) {
  return (
    <Tag ref={ref as Ref<HTMLElement & HTMLDivElement>} className={cn('hq-zone-card hq-city-card', className)} {...rest}>
      {handle}
      <div className="hq-card-head">
        <div className="hq-card-head-main">
          {header ?? (
            <>
              {eyebrow && <p className="hq-eyebrow">{eyebrow}</p>}
              {title && <h3 id={titleId}>{title}</h3>}
            </>
          )}
        </div>
        {(tools || onClose) && (
          <div className="hq-card-head-tools">
            {tools}
            {onClose && (
              <button ref={closeRef} type="button" className="hq-zone-close" onClick={onClose} aria-label={closeLabel}>
                <X aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </div>
      <div className="hq-card-body">{children}</div>
      {footer && <div className={cn('hq-card-foot', footerClassName)}>{footer}</div>}
    </Tag>
  );
});
