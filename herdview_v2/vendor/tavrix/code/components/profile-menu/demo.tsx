/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import { ProfileMenu } from "./index";

export default function ProfileMenuDemo() {
  return (
    <ProfileMenu
      name="Lena Hartmann"
      email="lena.hartmann@fastmail.com"
      setup={{ done: 3, total: 5, next: "Add a profile photo" }}
    />
  );
}
