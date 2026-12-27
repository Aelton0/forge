interface AnvilIconProps {
  className?: string;
}

export function AnvilIcon({ className = 'w-6 h-6' }: AnvilIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M2 8.5h4.2V7c0-.6.5-1 1-1h11.3c.8 0 1.5.6 1.5 1.4V9c0 1.1-.8 2-1.9 2.3l-2.3.7c-.6.2-.9.7-.9 1.3v1.8c0 .7.5 1.3 1.2 1.5l1.9.6c.6.2 1 .7 1 1.3v1c0 .5-.4.9-.9.9H6.9c-.5 0-.9-.4-.9-.9v-1c0-.6.4-1.1 1-1.3l1.9-.6c.7-.2 1.2-.8 1.2-1.5v-1.8c0-.7-.5-1.3-1.2-1.4C6.4 11.5 4 10.6 2.5 9.2 2 8.9 2 8.5 2 8.5z" />
    </svg>
  );
}
