# UltraCare Documentation Index

Complete documentation for the UltraCare backend system.

## Quick Links

### 1. API Testing
📄 **[API_TESTING.md](./API_TESTING.md)**
- Complete curl commands for all endpoints
- Testing workflow examples
- Organized by feature (Dashboard, Referral, Collection, etc.)

### 2. Database Migration
📄 **[SUPABASE_MIGRATION.md](./SUPABASE_MIGRATION.md)**
- What migrations are and why they matter
- Step-by-step migration guide
- Verification steps
- Rollback procedures

### 3. Frontend Integration
📄 **[FRONTEND_INTEGRATION.md](./FRONTEND_INTEGRATION.md)**
- Complete API endpoint documentation
- React integration examples
- Authentication flow
- Error handling
- Role-based access implementation

### 4. RAG Implementation
📄 **[RAG_IMPLEMENTATION.md](./RAG_IMPLEMENTATION.md)**
- Three AI solution options (Ollama, Groq, OpenRouter)
- Offline/intranet deployment guide
- Cost comparison
- Implementation code
- Database schema for AI analyses

### 5. API Endpoints Reference
📄 **[API_ENDPOINTS.md](./API_ENDPOINTS.md)**
- All endpoints with request/response formats
- Authentication requirements
- Role-based access details

### 6. Project Walkthrough
📄 **[../brain/.../walkthrough.md](../../.gemini/antigravity/brain/367d34c6-efbf-4641-b516-a90c3a824db5/walkthrough.md)**
- Complete implementation overview
- Files created/modified
- Testing recommendations

### 7. TypeScript Notes
📄 **[TYPESCRIPT.md](./TYPESCRIPT.md)**
- TypeScript design decisions
- Supabase type handling
- Known issues and workarounds

## Quick Start Guide

### 1. Deploy Database
```bash
# Apply migration to Supabase
# See SUPABASE_MIGRATION.md for detailed steps
psql $DATABASE_URL < migrations/add_referral_system.sql
```

### 2. Test Endpoints
```bash
# Follow examples in API_TESTING.md
# Start with health check
curl http://127.0.0.1:3000/health
```

### 3. Build Frontend
```bash
# Use FRONTEND_INTEGRATION.md for React setup
# Configure API base URL
# Implement authentication
```

### 4. (Optional) Add AI Analysis
```bash
# Follow RAG_IMPLEMENTATION.md
# Choose solution based on deployment:
# - Offline/Intranet: Ollama
# - Cloud/Online: Groq API
```

## Architecture Overview

```
┌─────────────────┐
│   Frontend      │ (React)
│   React App     │
└────────┬────────┘
         │ HTTP/REST
         ▼
┌─────────────────┐
│   Backend       │ (Hono + TypeScript)
│   API Server    │
└────────┬────────┘
         │
    ┌────┴────┬─────────────┐
    ▼         ▼             ▼
┌────────┐ ┌──────┐   ┌──────────┐
│Supabase│ │ RAG  │   │ Storage  │
│  DB    │ │  AI  │   │ (Images) │
└────────┘ └──────┘   └──────────┘
```

## Features

### Core Features
- ✅ Patient management
- ✅ Case tracking
- ✅ Report generation
- ✅ Collection reporting
- ✅ Referral management
- ✅ Role-based dashboards

### Reporting Features
- ✅ PDF export (HTML)
- ✅ Excel export
- ✅ Markdown export
- ✅ Date range filtering
- ✅ Financial year defaults
- ✅ Modified collection reports

### Advanced Features (Optional)
- 🔄 AI report analysis (RAG)
- 🔄 Offline/intranet support
- 🔄 Real-time notifications

## User Roles

### Doctor
- Full access to all features
- Can create and edit reports
- Can update report images/descriptions
- Sees AI analysis on dashboard
- Can export all reports

### Staff
- Can create patients and cases
- Can view reports (read-only)
- Cannot edit reports
- Cannot see AI analysis
- Limited export access

## API Base URL

**Development**: `http://localhost:3000`
**Production**: Your deployed URL

## Authentication

All endpoints (except `/health`, `/register`, `/login`) require:

```
Authorization: Bearer YOUR_JWT_TOKEN
```

## Rate Limits

None currently - implement as needed for production

## Database

- **Platform**: Supabase (PostgreSQL)
- **Tables**: patients, cases, case_reports, referral_doctors, ai_analyses, etc.
- **Migrations**: Located in `/migrations`

## Environment Variables

```bash
# Required
SUPABASE_URL=your_supabase_url
SUPABASE_ANON_KEY=your_anon_key
JWT_SECRET=your_jwt_secret

# Optional (for RAG)
GROQ_API_KEY=your_groq_key
OLLAMA_URL=http://localhost:11434
OPENROUTER_API_KEY=your_openrouter_key
```

## Deployment Checklist

- [ ] Apply database migration
- [ ] Set environment variables
- [ ] Test all endpoints
- [ ] Configure CORS for frontend domain
- [ ] Set up SSL/HTTPS
- [ ] Configure backup strategy
- [ ] Set up monitoring
- [ ] Test offline functionality (if applicable)
- [ ] Load test with expected traffic
- [ ] Document admin procedures

## Support

### Common Issues
1. **CORS errors**: Configure CORS in backend
2. **Authentication fails**: Check JWT secret matches
3. **Database errors**: Verify migration applied
4. **AI not working**: Check API keys/Ollama setup

### Getting Help
- Check relevant documentation file
- Review error logs
- Test with curl first
- Verify database schema

## Development Workflow

1. **Make changes** to code
2. **Run build**: `npm run build`
3. **Test locally**: Use curl or Postman
4. **Test frontend**: Connect React app
5. **Deploy**: Push to production

## Testing Strategy

### Unit Tests
- Controller logic
- Utility functions
- Data transformations

### Integration Tests
- API endpoint flows
- Database operations
- Authentication

### Manual Tests
- Dashboard functionality
- Report generation
- Export features
- AI analysis

## Performance Notes

- Indexes created for common queries
- Date range queries optimized
- Pagination recommended for large lists
- Consider caching for dashboards

## Security Considerations

- JWT tokens for authentication
- Role-based access control
- SQL injection prevention (Supabase)
- XSS prevention (sanitize inputs)
- HIPAA compliance (for offline deployment)

## Future Enhancements

- [ ] Real-time updates (WebSockets)
- [ ] Email notifications
- [ ] SMS alerts
- [ ] Mobile app
- [ ] Advanced analytics
- [ ] Multi-language support
- [ ] Dark mode

## Contributing

1. Follow existing code style
2. Add tests for new features
3. Update documentation
4. Test thoroughly before deploying

## License

[Your license here]

## Version History

- **v1.0.0** (2024-01-15): Initial release
  - Core features
  - Dashboard system
  - Referral management
  - Collection reporting
  - Patient reports
