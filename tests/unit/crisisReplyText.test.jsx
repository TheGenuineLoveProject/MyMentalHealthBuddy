/**
 * @vitest-environment jsdom
 */
import React from "react";
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import CrisisReplyText from "../../client/src/components/CrisisReplyText.jsx";

afterEach(() => cleanup());

describe("CrisisReplyText", () => {
  it.each(["constructor", "toString", "__proto__", "hasOwnProperty"])(
    "renders the exact message %s without throwing",
    (message) => {
      const { container } = render(<CrisisReplyText text={message} />);
      expect(container.textContent).toBe(message);
      expect(container.querySelector("a")).toBeNull();
    },
  );

  it("links only the exact AYUDA al 988 phrase as a text action", () => {
    const ayuda = render(<CrisisReplyText text="envíe AYUDA al 988" />);
    const ayudaLink = ayuda.container.querySelector("a");
    expect(ayudaLink?.getAttribute("href")).toBe("sms:988?&body=AYUDA");
    cleanup();

    const ordinary = render(<CrisisReplyText text="pide ayuda al 988" />);
    const callLink = ordinary.container.querySelector("a");
    expect(callLink?.getAttribute("href")).toBe("tel:988");
  });
});
