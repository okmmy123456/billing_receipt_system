module.exports = {
  apps: [
    {
      name: 'billing-receipt-backend',
      cwd: 'D:\\non\\gravity\\Billing_receiptSystem\\backend',
      script: 'node_modules/tsx/dist/cli.mjs',
      args: 'src/index.ts',
      interpreter: 'node',
      env: {
        NODE_ENV: 'production',
      },
      autorestart: true,
      watch: false,
      max_memory_restart: '512M',
    },
    {
      name: 'billing-receipt-frontend',
      cwd: 'D:\\non\\gravity\\Billing_receiptSystem\\frontend',
      script: 'node_modules/next/dist/bin/next',
      args: 'start -H 0.0.0.0 -p 5016',
      interpreter: 'node',
      env: {
        NODE_ENV: 'production',
      },
      autorestart: true,
      watch: false,
      max_memory_restart: '512M',
    },
  ],
};
