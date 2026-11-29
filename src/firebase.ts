// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";

import { getFirestore } from "firebase/firestore";
import { getAuth } from "firebase/auth";
import { getFunctions } from "firebase/functions";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyB1WWcSaEbGrsVs6HWdb2vIvcQGBDthOgc",
  authDomain: "gadtac-88819.firebaseapp.com",
  projectId: "gadtac-88819",
  storageBucket: "gadtac-88819.firebasestorage.app",
  messagingSenderId: "202566731672",
  appId: "1:202566731672:web:bd5a150d852df901814ded",
  measurementId: "G-55B25ZD5G1"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);
export const functions = getFunctions(app, "asia-northeast1");
export { app };