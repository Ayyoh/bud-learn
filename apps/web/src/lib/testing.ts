import { screen } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";

/** Opens a dropdown and picks one of its choices. */
export async function pick(user: UserEvent, dropdown: HTMLElement, choice: string) {
  await user.click(dropdown);
  await user.click(await screen.findByRole("option", { name: choice }));
}
