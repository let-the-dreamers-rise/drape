"use client";
import { getApp, getApps, initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider, signInWithPopup, type User } from "firebase/auth";

const config = { apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY, authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN, projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID, storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET, messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID, appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID };
export const firebaseReady = Boolean(config.apiKey && config.projectId && config.appId);
const app = firebaseReady ? (getApps().length ? getApp() : initializeApp(config)) : undefined;
export async function signInWithGoogle(){ if (!app) throw new Error("Firebase is not configured."); return signInWithPopup(getAuth(app), new GoogleAuthProvider()); }
export async function firebaseToken(user?: User | null) { const active = user ?? (app ? getAuth(app).currentUser : null); if (!active) throw new Error("Sign in with Google to continue."); return active.getIdToken(); }
