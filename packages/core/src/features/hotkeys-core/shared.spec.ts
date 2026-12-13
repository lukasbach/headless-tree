import { describe, expect, it, vi } from "vitest";
import { TestTree } from "../../test-utils/test-tree";
import { selectionFeature } from "../selection/feature";
import { syncDataLoaderFeature } from "../sync-data-loader/feature";
import { hotkeysCoreController } from "./shared";
import { HotkeysCoreDataRef } from "./types";

describe("hotkeys-core shared controller", () => {
  it("uses the original DOM event object", async () => {
    const onTreeHotkey = vi.fn();
    const tree = await TestTree.default({ onTreeHotkey })
      .withFeatures(syncDataLoaderFeature, selectionFeature)
      .createTestCaseTree();

    const event = {
      code: "ArrowDown",
      key: "ArrowDown",
      prevented: false,
      preventDefault() {
        if (this !== event) {
          throw new TypeError("Illegal invocation");
        }

        this.prevented = true;
      },
      stopPropagation() {},
    };

    hotkeysCoreController.dispatchKeyDown(
      tree.instance,
      tree.instance.getDataRef<HotkeysCoreDataRef>(),
      event,
    );

    expect(event.prevented).toBe(true);
    expect(tree.instance.getFocusedItem().getId()).toBe("x11");
    expect(onTreeHotkey.mock.calls[0]?.[1]).toBe(event);
  });

  it("clears stale non-modifier keys when a modifier key is released", async () => {
    const handler = vi.fn();
    const tree = await TestTree.default({
      hotkeys: {
        customF2: {
          hotkey: "F2",
          handler,
        },
      },
    })
      .withFeatures(syncDataLoaderFeature)
      .createTestCaseTree();
    const dataRef = tree.instance.getDataRef<HotkeysCoreDataRef>();

    hotkeysCoreController.dispatchKeyDown(tree.instance, dataRef, {
      code: "MetaLeft",
      key: "Meta",
    });
    hotkeysCoreController.dispatchKeyDown(tree.instance, dataRef, {
      code: "KeyZ",
      key: "z",
    });
    hotkeysCoreController.dispatchKeyUp(dataRef, {
      code: "MetaLeft",
      key: "Meta",
    });
    hotkeysCoreController.dispatchKeyDown(tree.instance, dataRef, {
      code: "F2",
      key: "F2",
    });

    expect(handler).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["Alt+KeyC", "AltLeft", "Alt"],
    ["Alt+KeyC", "AltRight", "Alt"],
    ["Meta+KeyC", "MetaLeft", "Meta"],
    ["Meta+KeyC", "MetaRight", "Meta"],
  ])(
    "matches %s when %s is pressed",
    async (hotkey, modifierCode, modifierKey) => {
      const handler = vi.fn();
      const tree = await TestTree.default({
        hotkeys: {
          customModifierHotkey: {
            hotkey,
            handler,
          },
        },
      })
        .withFeatures(syncDataLoaderFeature)
        .createTestCaseTree();
      const dataRef = tree.instance.getDataRef<HotkeysCoreDataRef>();

      hotkeysCoreController.dispatchKeyDown(tree.instance, dataRef, {
        code: modifierCode,
        key: modifierKey,
      });
      hotkeysCoreController.dispatchKeyDown(tree.instance, dataRef, {
        code: "KeyC",
        key: "c",
      });

      expect(handler).toHaveBeenCalledTimes(1);
    },
  );
  it("keeps the preset key combination when a hotkey is partially overridden", async () => {
    const tree = await TestTree.default({
      hotkeys: { focusNextItem: { preventDefault: false } },
    })
      .withFeatures(syncDataLoaderFeature, selectionFeature)
      .createTestCaseTree();

    const preventDefault = vi.fn();
    hotkeysCoreController.dispatchKeyDown(
      tree.instance,
      tree.instance.getDataRef<HotkeysCoreDataRef>(),
      { code: "ArrowDown", key: "ArrowDown", preventDefault },
    );

    expect(tree.instance.getFocusedItem().getId()).toBe("x11");
    expect(preventDefault).not.toHaveBeenCalled();
  });

  it("ignores a hotkey that is set to undefined", async () => {
    const tree = await TestTree.default({
      hotkeys: { focusNextItem: undefined },
    })
      .withFeatures(syncDataLoaderFeature, selectionFeature)
      .createTestCaseTree();

    expect(() =>
      hotkeysCoreController.dispatchKeyDown(
        tree.instance,
        tree.instance.getDataRef<HotkeysCoreDataRef>(),
        { code: "ArrowDown", key: "ArrowDown" },
      ),
    ).not.toThrow();
    expect(tree.instance.getFocusedItem().getId()).toBe("x11");
  });
});
