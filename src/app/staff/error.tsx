"use client";

import shared from "../booking.module.css";

export default function StaffError() {
  return (
    <>
      <h1>Could not load the staff page</h1>
      <p>Check your internet connection and try again.</p>
      <button type="button" className={shared.primary} onClick={() => window.location.reload()}>
        Try again
      </button>
    </>
  );
}
