"""Normalize a four-column transparent unit sheet for predictable CSS cropping."""

from __future__ import annotations

import argparse
from collections import deque
from pathlib import Path

from PIL import Image, ImageFilter


FRAME_WIDTH = 384
FRAME_HEIGHT = 576
TIER_SCALE = (0.88, 0.92, 0.96, 1.0)


def visible_bbox(image: Image.Image) -> tuple[int, int, int, int] | None:
    alpha = image.getchannel("A").point(lambda value: 255 if value > 10 else 0)
    return alpha.getbbox()


def find_column_cuts(source: Image.Image) -> list[int]:
    """Find three low-alpha gutters near the expected quarter boundaries."""
    alpha = source.getchannel("A")
    counts = [0] * source.width
    pixels = alpha.load()
    for x in range(source.width):
        counts[x] = sum(1 for y in range(source.height) if pixels[x, y] > 24)

    radius = max(3, source.width // 300)
    cuts = [0]
    for index in range(1, 4):
        expected = round(index * source.width / 4)
        search_radius = round(source.width * 0.12)
        start = max(cuts[-1] + 1, expected - search_radius)
        end = min(source.width - 1, expected + search_radius)
        candidates = []
        for x in range(start, end + 1):
            score = sum(counts[max(0, x - radius):min(source.width, x + radius + 1)])
            candidates.append((score, abs(x - expected), x))
        cuts.append(min(candidates)[2])
    cuts.append(source.width)
    return cuts


def keep_primary_component(image: Image.Image) -> Image.Image:
    """Remove disconnected fragments that belong to a neighboring unit."""
    alpha = image.getchannel("A").point(lambda value: 255 if value > 10 else 0)
    connected = alpha.filter(ImageFilter.MaxFilter(3))
    pixels = connected.load()
    visited = bytearray(image.width * image.height)
    largest: list[tuple[int, int]] = []

    for y in range(image.height):
        for x in range(image.width):
            offset = y * image.width + x
            if visited[offset] or pixels[x, y] == 0:
                continue
            visited[offset] = 1
            queue = deque([(x, y)])
            component: list[tuple[int, int]] = []
            while queue:
                current_x, current_y = queue.popleft()
                component.append((current_x, current_y))
                for next_y in range(max(0, current_y - 1), min(image.height, current_y + 2)):
                    for next_x in range(max(0, current_x - 1), min(image.width, current_x + 2)):
                        next_offset = next_y * image.width + next_x
                        if visited[next_offset] or pixels[next_x, next_y] == 0:
                            continue
                        visited[next_offset] = 1
                        queue.append((next_x, next_y))
            if len(component) > len(largest):
                largest = component

    keep = Image.new("L", image.size, 0)
    keep_pixels = keep.load()
    for x, y in largest:
        keep_pixels[x, y] = 255
    original_alpha = image.getchannel("A")
    image.putalpha(Image.composite(original_alpha, Image.new("L", image.size, 0), keep))
    return image


def normalize(input_path: Path, output_path: Path) -> None:
    source = Image.open(input_path).convert("RGBA")
    output = Image.new("RGBA", (FRAME_WIDTH * 4, FRAME_HEIGHT), (0, 0, 0, 0))
    cuts = find_column_cuts(source)

    for index in range(4):
        left = cuts[index]
        right = cuts[index + 1]
        frame = source.crop((left, 0, right, source.height))
        bbox = visible_bbox(frame)
        if bbox is None:
            continue
        subject = frame.crop(bbox)
        scale = TIER_SCALE[index]
        max_width = round(FRAME_WIDTH * 0.91 * scale)
        max_height = round(FRAME_HEIGHT * 0.93 * scale)
        ratio = min(max_width / subject.width, max_height / subject.height)
        resized = subject.resize(
            (max(1, round(subject.width * ratio)), max(1, round(subject.height * ratio))),
            Image.Resampling.LANCZOS,
        )
        frame_output = Image.new("RGBA", (FRAME_WIDTH, FRAME_HEIGHT), (0, 0, 0, 0))
        x = (FRAME_WIDTH - resized.width) // 2
        baseline = FRAME_HEIGHT - 10
        y = baseline - resized.height
        frame_output.alpha_composite(resized, (x, y))
        frame_output = keep_primary_component(frame_output)
        output.alpha_composite(frame_output, (index * FRAME_WIDTH, 0))

    output_path.parent.mkdir(parents=True, exist_ok=True)
    output.save(output_path, "WEBP", quality=92, method=6, exact=True)
    print(f"Wrote {output_path} ({output.width}x{output.height}); cuts={cuts}")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("input", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    normalize(args.input, args.output)


if __name__ == "__main__":
    main()
