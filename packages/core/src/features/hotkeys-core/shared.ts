import {
  CustomHotkeysConfig,
  HotkeysConfig,
  TreeInstance,
} from "../../types/core";
import { HotkeyConfig, HotkeysCoreDataRef } from "./types";

// e.code may be empty or "Unidentified" on mobile virtual keyboards
// or during IME composition, so we fall back to e.key
const resolveKeyCode = (event: Pick<KeyboardEvent, "code" | "key">) =>
  event.code !== "" && event.code !== "Unidentified" ? event.code : event.key;

const specialKeys: Record<string, RegExp> = {
  letter: /^Key[A-Z]$/,
  letterornumber: /^(Key[A-Z]|Digit[0-9])$/,
  plus: /^(NumpadAdd|Plus)$/,
  minus: /^(NumpadSubtract|Minus)$/,
  control: /^(ControlLeft|ControlRight)$/,
  shift: /^(ShiftLeft|ShiftRight)$/,
  alt: /^(AltLeft|AltRight)$/,
  meta: /^(MetaLeft|MetaRight)$/,
  metaorcontrol: /^(MetaLeft|MetaRight|ControlLeft|ControlRight)$/,
  enter: /^(Enter|NumpadEnter)$/,
};

const modifierKeyCodes = new Set([
  "MetaLeft",
  "MetaRight",
  "Meta",
  "ControlLeft",
  "ControlRight",
  "Control",
  "AltLeft",
  "AltRight",
  "Alt",
  "ShiftLeft",
  "ShiftRight",
  "Shift",
]);

const testHotkeyMatch = (
  pressedKeys: Set<string>,
  tree: TreeInstance<any>,
  hotkey: HotkeyConfig<any>,
) => {
  const supposedKeys = hotkey.hotkey.toLowerCase().split("+"); // TODO:breaking deprecate auto-lowercase
  const doKeysMatch = supposedKeys.every((key) => {
    if (key in specialKeys) {
      return [...pressedKeys].some((pressedKey) =>
        specialKeys[key].test(pressedKey),
      );
    }

    // TODO:breaking deprecate auto-lowercase
    const pressedKeysLowerCase = [...pressedKeys].map((pressedKey) =>
      pressedKey.toLowerCase(),
    );

    return (
      pressedKeysLowerCase.includes(key.toLowerCase()) ||
      pressedKeysLowerCase.includes(`key${key.toLowerCase()}`) // TODO:breaking deprecate e.key character matching
    );
  });
  const isEnabled = !hotkey.isEnabled || hotkey.isEnabled(tree);
  return doKeysMatch && isEnabled && pressedKeys.size === supposedKeys.length;
};

const mergeHotkeyConfig = (
  preset: Partial<HotkeyConfig<any>> | undefined,
  custom: Partial<HotkeyConfig<any>> | undefined,
) => ({ ...preset, ...custom }) as Partial<HotkeyConfig<any>>;

const findHotkeyMatch = (
  pressedKeys: Set<string>,
  tree: TreeInstance<any>,
  presets: HotkeysConfig<any>,
  custom: CustomHotkeysConfig<any> | undefined,
) => {
  // Merge each hotkey with its preset, so that a partial override such as
  // `{ focusNextItem: { preventDefault: false } }` keeps the preset's key
  // combination, and an entry set to `undefined` falls back to the preset.
  const names = new Set([
    ...Object.keys(presets),
    ...Object.keys(custom ?? {}),
  ]);
  return [...names].find((name) => {
    const hotkey = mergeHotkeyConfig(
      presets[name as keyof HotkeysConfig<any>],
      custom?.[name as keyof CustomHotkeysConfig<any>],
    );
    return (
      typeof hotkey.hotkey === "string" &&
      testHotkeyMatch(pressedKeys, tree, hotkey as HotkeyConfig<any>)
    );
  }) as keyof HotkeysConfig<any> | undefined;
};

export const hotkeysCoreController = {
  clearPressedKeys: (dataRef: { current: HotkeysCoreDataRef }) => {
    dataRef.current.pressedKeys = new Set();
  },

  dispatchKeyDown: (
    tree: TreeInstance<any>,
    dataRef: { current: HotkeysCoreDataRef },
    eventLike: Partial<KeyboardEvent>,
    options: {
      isInputFocused?: boolean;
      releaseAfterDispatch?: boolean;
    } = {},
  ) => {
    const { isInputFocused = false, releaseAfterDispatch = false } = options;
    const { ignoreHotkeysOnInputs, onTreeHotkey, hotkeys } = tree.getConfig();
    if (isInputFocused && ignoreHotkeysOnInputs) {
      return;
    }

    const resolvedCode = resolveKeyCode({
      code: eventLike.code ?? "",
      key: eventLike.key ?? "",
    });

    dataRef.current.pressedKeys ??= new Set();
    const isNewKey = !dataRef.current.pressedKeys.has(resolvedCode);
    if (resolvedCode) {
      dataRef.current.pressedKeys.add(resolvedCode);
    }

    const hotkeyName = findHotkeyMatch(
      dataRef.current.pressedKeys,
      tree,
      tree.getHotkeyPresets(),
      hotkeys,
    );

    if (releaseAfterDispatch && resolvedCode) {
      // JS respects composite keydowns while input elements are focused, and
      // doesnt send the associated keyup events with the same key name
      dataRef.current.pressedKeys.delete(resolvedCode);
    }

    if (!hotkeyName) {
      return;
    }

    const hotkeyConfig = mergeHotkeyConfig(
      tree.getHotkeyPresets()[hotkeyName],
      hotkeys?.[hotkeyName],
    ) as HotkeyConfig<any>;

    if (typeof hotkeyConfig.handler !== "function") {
      return;
    }

    if (!hotkeyConfig.allowWhenInputFocused && isInputFocused) {
      return;
    }

    if (!hotkeyConfig.canRepeat && !isNewKey) {
      return;
    }

    if (hotkeyConfig.preventDefault) {
      eventLike.preventDefault?.();
    }

    hotkeyConfig.handler(eventLike as KeyboardEvent, tree);
    onTreeHotkey?.(hotkeyName, eventLike as KeyboardEvent);
  },

  dispatchKeyUp: (
    dataRef: { current: HotkeysCoreDataRef },
    eventLike: Partial<KeyboardEvent>,
  ) => {
    const resolvedCode = resolveKeyCode({
      code: eventLike.code ?? "",
      key: eventLike.key ?? "",
    });
    if (!resolvedCode) {
      return;
    }

    dataRef.current.pressedKeys ??= new Set();
    if (modifierKeyCodes.has(resolvedCode)) {
      dataRef.current.pressedKeys = new Set(
        [...dataRef.current.pressedKeys].filter((pressedKey) =>
          modifierKeyCodes.has(pressedKey),
        ),
      );
    }

    dataRef.current.pressedKeys.delete(resolvedCode);
  },
};
