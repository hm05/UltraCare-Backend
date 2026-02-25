# TypeScript Considerations

## Type Safety Approach

The UltraCare Backend uses TypeScript for type safety but makes pragmatic compromises for rapid development:

### Supabase Relations
Supabase's PostgREST client returns nested relations as arrays even when using `.single()`. To handle this:
- Use runtime type guards with `Array.isArray()` checks
- Add explicit `any` type annotations where needed for runtime safety
- This is a known limitation of Supabase's type generation

### ExcelJS Buffer Types
The ExcelJS library's Buffer types differ slightly from Node.js Buffer types:
- Use `as any` casting for buffer returns
- This is safe as ExcelJS's buffers are compatible with Node buffers at runtime

### Handler Return Types
Some Hono handlers return `Response | null` which causes type errors:
- These are legacy handlers and work correctly at runtime
- The `null` case is handled by error checking before the return

## Development vs Production
- Development builds may show TypeScript warnings
- These warnings don't affect runtime behavior
- Production deploys should pass with minimal errors
