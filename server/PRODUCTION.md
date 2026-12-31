# Production Deployment Guide

## Vercel and Neon

This is how the hosted app is deployed (see [decision 0029](../docs/decisions/0029-host-on-vercel-and-neon.md)). The PM2 sections below are for running the server on your own machine instead.

### Set up once

1. Import the repository into a Vercel project. [`vercel.json`](../vercel.json) defines the two services. Set **Root Directory** to the repository root (`./`) and the framework preset to **Services**, or Vercel ignores them.
2. Under **Storage**, add Neon and connect it to the project. Give the variables to Production and Preview, and create a database branch for **Preview only**.
3. Set environment variables:
   - `API_BEARER_TOKEN` and `ORGANIZER_TOKEN`: the two passwords, which must differ.
   - `NEXT_PUBLIC_DERBY_API_URL`, **Production only**: the site address, with no `/api` or trailing slash. It is built into the app, so redeploy after changing it.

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

- Log in with both passwords.
- Open **Help**; those pages are built from `docs/guides`.
- Add a test racer with a car photo, then download a backup. Vercel's body limit of about 4.5 MB can break backup and restore once there are many photos; if so, use the [command-line export](../README.md#export-the-database), with `DATABASE_URL` set to the Neon string as above.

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
