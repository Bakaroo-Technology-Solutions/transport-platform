import { ThemeProvider } from "@mui/material/styles";
import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { StatusChip } from "./StatusChip";
import { createAppTheme } from "../theme/theme";

function rgb(hex: string) {
  const value = hex.replace("#", "");
  const normalized = value.length === 3 ? [...value].map((channel) => channel + channel).join("") : value;
  const channels = [0, 2, 4].map((offset) => Number.parseInt(normalized.slice(offset, offset + 2), 16));
  return `rgb(${channels.join(", ")})`;
}

it("uses each theme's accessible status foreground", () => {
  for (const mode of ["light", "dark"] as const) {
    const theme = createAppTheme(undefined, "admin", mode);
    const { unmount } = render(
      <ThemeProvider theme={theme}>
        <StatusChip value="ACTIVE" />
      </ThemeProvider>,
    );

    const chip = screen.getByText("Active").closest(".MuiChip-root");
    expect(chip).not.toBeNull();
    expect(getComputedStyle(chip as HTMLElement).color).toBe(rgb(theme.palette.success.dark));
    expect(getComputedStyle(chip as HTMLElement).backgroundColor).toBe(rgb(theme.palette.success.light));
    unmount();
  }
});
