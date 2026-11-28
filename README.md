# Expense Tracker Monorepo

A full-stack mobile expense tracking application built with **React Native / Expo (SDK 58)** and a **NestJS + Prisma (SQLite)** backend.

## Project Structure

```
expense_tracker/
├── apps/
│   ├── api/                 # NestJS backend service
│   │   ├── prisma/          # Prisma schema and SQLite database
│   │   └── src/             # API modules (auth, expenses, categories, vendors, etc.)
│   └── mobile/              # Expo React Native mobile application
│       └── src/
│           ├── app/         # Expo Router file-based screens
│           │   ├── (tabs)/  # Bottom tabs: Dashboard, Expenses, Add, More
│           │   └── expense/ # Expense detail and edit routes
│           ├── components/  # Shared UI components
│           ├── features/    # Domain-specific components & services
│           └── services/    # API client
└── packages/
    └── shared/              # Shared TypeScript types and constants
```

## Running the Application

### 1. Start the Backend API

```bash
cd apps/api
npm start
```
*The API runs on port 3001 (`http://localhost:3001` or your LAN IP).*

### 2. Start the Mobile App (Expo Go)

```bash
cd apps/mobile
npx expo start
```
*Scan the generated QR code using the **Expo Go** app on your phone (iOS / Android).*
