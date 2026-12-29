import { describe, expect, it, vi } from "vitest";
import { TestTree } from "../../test-utils/test-tree";
import { renamingFeature } from "../renaming/feature";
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

  it("completes renaming in an input when only preventDefault is overridden", async () => {
    const onRename = vi.fn();
    const tree = await TestTree.default({
      hotkeys: { completeRenaming: { preventDefault: true } },
      onRename,
    })
      .withFeatures(syncDataLoaderFeature, renamingFeature)
      .createTestCaseTree();
    tree.item("x11").startRenaming();
    const preventDefault = vi.fn();

    hotkeysCoreController.dispatchKeyDown(
      tree.instance,
      tree.instance.getDataRef<HotkeysCoreDataRef>(),
      { code: "Enter", preventDefault },
      { isInputFocused: true },
    );

    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(onRename).toHaveBeenCalledWith(tree.item("x11"), "x11");
    expect(tree.instance.isRenamingItem()).toBe(false);
  });

  it("keeps the preset enabled check when remapping a hotkey", async () => {
    const onTreeHotkey = vi.fn();
    const tree = await TestTree.default({
      hotkeys: { completeRenaming: { hotkey: "F3" } },
      onTreeHotkey,
    })
      .withFeatures(syncDataLoaderFeature, renamingFeature)
      .createTestCaseTree();
    const dataRef = tree.instance.getDataRef<HotkeysCoreDataRef>();
    const event = { code: "F3" };

    hotkeysCoreController.dispatchKeyDown(tree.instance, dataRef, event);
    expect(onTreeHotkey).not.toHaveBeenCalled();

    hotkeysCoreController.dispatchKeyUp(dataRef, event);
    tree.item("x11").startRenaming();
    hotkeysCoreController.dispatchKeyDown(tree.instance, dataRef, event);
    expect(onTreeHotkey).toHaveBeenCalledWith("completeRenaming", event);
  });
});
