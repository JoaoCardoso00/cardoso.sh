import { createFileRoute } from '@tanstack/react-router'

// Always the river. See `LINKS` in `lib/mode.ts`.
export const Route = createFileRoute('/{-$locale}/_home/river')({})
