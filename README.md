This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
# who_park_v1



curl -L -X POST "https://script.google.com/macros/s/AKfycbxNvw8aUwV8kYMsFGFHKfa3GeAONN8s50mFZwYc-wvsb5J1KmFF2F9zVZDlbuC1mxYhlQ/exec" \
  -H "Content-Type: application/json" \
  -d '{
    "orderId": "order_test_12345",
    "paymentId": "pay_test_67890",
    "userEmail": "test@whopark.in",
    "plan": "WHO PARK Plus + Sticker",
    "amount": 299,
    "vehiclePlate": "MH 12 AB 1234",
    "receiverName": "Aditya Vaste",
    "mobileNumber": "9876543210",
    "pincode": "411028",
    "address": "Flat 101, Ratan Neptune, Hadapsar",
    "city": "Pune",
    "state": "Maharashtra"
  }'