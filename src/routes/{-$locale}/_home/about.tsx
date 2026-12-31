import { createFileRoute } from '@tanstack/react-router'

// Always the plain page. See `LINKS` in `lib/mode.ts`.
export const Route = createFileRoute('/{-$locale}/_home/about')({})
