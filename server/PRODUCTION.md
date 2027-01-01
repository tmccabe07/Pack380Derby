# Production Deployment Guide

## Vercel and Neon

This is how the hosted app is deployed (see [decision 0029](../docs/decisions/0029-host-on-vercel-and-neon.md)). The PM2 sections below are for running the server on your own machine instead.

### Set up once

1. Use one Vercel project for the app and its database. If you added Neon first, the project already exists: connect the repository under **Settings → Git** instead of importing it again.
2. Under **Settings → Build and Deployment**, set the framework preset to **Services** and leave **Root Directory** empty (the repository root). Otherwise [`vercel.json`](../vercel.json), which defines the `app` and `server` services, is ignored or only partly used.
3. Under **Storage**, add Neon and connect it to the project. Give the variables to Production and Preview, and create a database branch for **Preview only**.
4. Add photo storage under **Storage → Create → Blob**. Choose **Private** access (it can't be changed later) and the same region as the server. Connect it to the project for **Production** only. Never connect that store to Preview; if previews need photo storage, create a second private store for **Preview**. Redeploy afterwards. Without a store, photos are kept in the database.
5. Set environment variables:
   - `API_BEARER_TOKEN` and `ORGANIZER_TOKEN`: the two passwords, which must differ.
   - `NEXT_PUBLIC_DERBY_API_URL`, **Production only**: the site address, such as `https://pack380dc.org`, with no `/api` or trailing slash. Turn **Sensitive** off; Vercel refuses a secret `NEXT_PUBLIC_` variable. It is built into the app, so redeploy after changing it.
   - If Vercel says a variable already exists but you don't see it, reload the page and clear the filters.
6. Under **Settings → Domains**, add the domain and create the DNS records Vercel shows (ours are at Porkbun). `pack380dc.org` must serve **Production**, and `www.pack380dc.org` must redirect to it. The other way round, login fails with "Can't reach the server".

### Deploy

Merging into `main` deploys. To deploy without a new commit, for example after connecting the repository or changing a variable, open **Deployments → Create Deployment** and enter `main`.

### Apply migrations

Do this for a new database, and before deploying a change that adds a migration. Back up first if it holds data.

In the Neon console, choose **Connect**, turn **Connection pooling** off and copy the string from `postgresql://` to the end. Then, from `server/` in PowerShell:

```powershell
$env:DATABASE_URL = Read-Host "Paste here"
npx.cmd prisma migrate deploy
Remove-Item Env:DATABASE_URL
```

Paste at the `Paste here:` prompt, without quotes. The output must name a `neon.tech` host; `localhost` means the variable was not set. For error `P1001` (the database may be asleep), add `&connect_timeout=30` to the end of the string.

The string contains the database password. Don't commit or share it.

### Check after deploying

- Open `/api/docs`; it shows the API documentation if the server is running.
- Log in with both passwords.
- Open **Help**; those pages are built from `docs/guides`.
- Add a test racer with a car photo. It should show on **Cars**, and a file should appear in the Blob store.

### Photos

Photos are in Vercel Blob, not in backups. To copy them to or from your machine, you need the Neon connection string and the store's read-write token (**Storage** → the Blob store → the `BLOB_READ_WRITE_TOKEN` value). From `server/` in PowerShell:

```powershell
$env:DATABASE_URL = Read-Host "Paste the connection string"
$env:BLOB_READ_WRITE_TOKEN = Read-Host "Paste the Blob token"
npx.cmd ts-node scripts/export-photos.ts    # saves to ../data/photos
npx.cmd ts-node scripts/import-photos.ts    # only after restoring a backup
Remove-Item Env:DATABASE_URL, Env:BLOB_READ_WRITE_TOKEN
```

Run only the one you need. The folder has real event photos, so keep it out of git. Don't share the token.

### Clear test data

This erases racers, cars, races, heats, votes and **vote categories** without asking. Competition settings (lanes, dens) stay, and so does the record of which results are published.

1. In the app, **unpublish** any published semifinal, final and Best of the Rest results, so the next event's results don't show early.
2. **Download backup** and [export the photos](#photos) if you might want the data again.
3. From `server/` in PowerShell, using the connection string as in [Apply migrations](#apply-migrations):
   ```powershell
   $env:DATABASE_URL = Read-Host "Paste here"
   $env:DATABASE_URL -replace ':[^:@/]+@', ':****@'
   ```
   Check that the second line shows the `neon.tech` host. If it is blank, stop: the script would erase your local database instead.
4. Erase, then forget the connection string. The Blob token lets the script delete the photos too:
   ```powershell
   $env:BLOB_READ_WRITE_TOKEN = Read-Host "Paste the Blob token"
   npx.cmd ts-node scripts/clear-db.ts
   Remove-Item Env:DATABASE_URL, Env:BLOB_READ_WRITE_TOKEN
   ```
5. Add the vote categories again.

## Running as a Background Process with PM2

This guide explains how to run the Pinewood Derby server as a background process in production using PM2.

## Prerequisites

Run these from `server/`.

1. Create `prod.env` with `DATABASE_URL`, `API_BEARER_TOKEN` and `ORGANIZER_TOKEN` (see [SETUP_AUTHENTICATION.md](../SETUP_AUTHENTICATION.md)). For HTTPS, set `USE_SSL=true` and put `derby.key` and `derby.crt` in `server/`.

2. Install, generate the database client and build:
   ```bash
   npm ci
   npx prisma generate
   npm run build
   ```

3. Back up the database, then apply new migrations:
   ```bash
   npx dotenv -e prod.env -- npx prisma migrate deploy
   ```

> **Never run `npm run db:migrate` in production.** It runs `prisma migrate dev`, which is for development and can offer to reset the database, erasing its data.

## PM2 Commands

### Start the server in background
PM2 does not read `prod.env` by itself, so load it when starting:

```bash
npx dotenv -e prod.env -- npm run pm2:start
```

This starts the server as a daemon process that:
- Runs in the background
- Auto-restarts on crashes
- Manages logs automatically
- Survives terminal closure

### View logs
```bash
npm run pm2:logs
```

Or view specific log files:
- `logs/pm2-error.log` - Error logs only
- `logs/pm2-out.log` - Standard output
- `logs/pm2-combined.log` - All logs combined

### Check server status
```bash
npm run pm2:status
```

### Restart the server
```bash
npm run pm2:restart
```

A plain restart keeps the old settings. After changing `prod.env`:

```bash
npx dotenv -e prod.env -- npm run pm2:restart -- --update-env
```

### Stop the server
```bash
npm run pm2:stop
```

### Remove from PM2
```bash
npm run pm2:delete
```

## Configuration

The PM2 configuration is in [`ecosystem.config.js`](ecosystem.config.js):

```javascript
{
  name: 'pinewood-derby-server',
  script: 'dist/src/main.js',
  instances: 1,
  exec_mode: 'cluster',
  autorestart: true,
  max_memory_restart: '1G',
  env_production: {
    NODE_ENV: 'prod',
    PORT: 3000
  }
}
```

### Customization Options

- **instances**: Number of instances (set to `'max'` to use all CPU cores)
- **max_memory_restart**: Restart if memory exceeds this limit
- **PORT**: Change the server port
- Add more environment variables in `env_production`

## Auto-start on System Reboot

To make PM2 start automatically after a server reboot:

```bash
# Generate startup script
pm2 startup

# Save current PM2 process list
pm2 save
```

## Monitoring

### Real-time monitoring
```bash
pm2 monit
```

### Web-based monitoring (optional)
```bash
pm2 install pm2-logrotate  # Install log rotation
pm2 plus                    # PM2 Plus monitoring (requires account)
```

## Log Rotation

To prevent log files from growing too large:

```bash
pm2 install pm2-logrotate
pm2 set pm2-logrotate:max_size 10M
pm2 set pm2-logrotate:retain 7
```

## Alternative: Running Without PM2

If you prefer not to use PM2, you can run the server directly:

### Using nohup (Linux/Mac)
```bash
mkdir -p logs
nohup npm run start:prod > logs/server.log 2>&1 &
```

`start:prod` loads `prod.env`.

### Using Windows Service

For Windows production servers, consider using [node-windows](https://www.npmjs.com/package/node-windows) to create a Windows Service:

```bash
npm install -g node-windows
```

## Deployment Checklist

- [ ] Build the application: `npm run build`
- [ ] Configure `prod.env` with production settings
- [ ] Back up the database
- [ ] Apply migrations: `npx dotenv -e prod.env -- npx prisma migrate deploy`
- [ ] Start with PM2: `npx dotenv -e prod.env -- npm run pm2:start`
- [ ] Verify server is running: `npm run pm2:status`
- [ ] Check logs: `npm run pm2:logs`
- [ ] Set up auto-restart on reboot: `pm2 startup && pm2 save`
- [ ] Configure log rotation: `pm2 install pm2-logrotate`

## Troubleshooting

### Server won't start
1. Check PM2 logs: `npm run pm2:logs`
2. Verify the build completed: check `dist/` directory
3. Check environment variables in `prod.env`
4. Ensure database is accessible

### High memory usage
- Adjust `max_memory_restart` in `ecosystem.config.js`
- Check for memory leaks in application code

### Can't see logs
- Ensure `logs/` directory exists and has write permissions
- Check PM2 log paths: `pm2 show pinewood-derby-server`

## Additional Resources

- [PM2 Documentation](https://pm2.keymetrics.io/docs/usage/quick-start/)
- [NestJS Production Best Practices](https://docs.nestjs.com/)
