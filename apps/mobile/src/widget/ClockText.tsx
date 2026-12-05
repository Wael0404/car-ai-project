"use no memo";
import { TextWidget, type TextWidgetProps } from "react-native-android-widget";

/**
 * The time or the date, live on the home screen: the widget library draws
 * the widget as one image, which would show a stale time, so the app's
 * patch of the library (patches/react-native-android-widget) leaves this
 * text's place empty in the image and has Android draw a TextClock there,
 * with the same size, color and weight. It ticks by itself.
 *
 * `text` is what the image shows where the patch is missing (the
 * development app built before it): the time when it was drawn.
 * The formats are Android's (TextClock): "HH:mm", "EEEE d MMMM"...
 */
type ClockTextProps = TextWidgetProps & { format24: string; format12: string };

export function ClockText(_: ClockTextProps) {
  return null;
}
ClockText.__name__ = "TextWidget";
ClockText.convertProps = ({ format24, format12, ...props }: ClockTextProps) => ({
  ...TextWidget.convertProps(props),
  clock: { format24, format12 },
});
