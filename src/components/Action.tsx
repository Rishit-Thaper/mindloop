import type { ButtonHTMLAttributes } from 'react';
import { AppLink } from '../navigation/AppNavigation';

export function TextLink({
  to,
  children,
  className = '',
}: {
  to: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <AppLink to={to} className={'text-action ' + className}>
      {children}
    </AppLink>
  );
}

export function TextButton({
  className = '',
  type = 'button',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type={type} className={'text-action ' + className} {...props} />;
}
