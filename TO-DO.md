---
Title: TO-DO
---

# TO-DO MarkdownEditor.Web

## BUG: Copy and Paste Loses Formatting 

The bug has already been fixed in MarkPad and MaxMark. Fix it here.

## Support Tables

The following table does not seem to be supported:

| Shared Path (`libraries\Native.UI.Shared\`) | Extracted From (`libraries\Native.UI.Windows\src\`) | Notes | |---|---|---|
| `Core\Component.cs` | `Core\Component.cs` | Two-tree `Owner` + `Link<T>` hub |
| `Core\Enums.cs` | `Core\Enums.cs` | Add `KeyModifiers.Primary`, `PlatformKind`, `ThemePreset` |
| `Core\Actions.cs` | `Core\Actions.cs` | `Action`, `ActionList`, `KeyGesture` |
| `Core\RelayCommand.cs` | `Core\RelayCommand.cs` | Zero-reflection command |
| `Drawing\Geometry.cs` | `Drawing\Geometry.cs` | `Color`, `Point`, `Size`, `Rect`, `PointF`, `SizeF`, `RectF`, `Padding`, `Matrix3x2` |
| `Drawing\SvgParser.cs` | Split pure XML/path parser out of `Drawing\SvgDocument.cs` | Keeps SVG rendering over public `Canvas` API |
| `Drawing\Themes.cs` | `Drawing\Themes.cs` | `ThemePalette` + `MacLight`/`MacDark`/`AdwaitaLight`/`AdwaitaDark` presets |
| `Layout\LayoutEngine.cs` | `Layout\LayoutEngine.cs` | `DpiScale`, `DockAnchorLayout`, `FlowLayout`, `GridLayout`, `SplitLayout` |
| `Layout\WpfLayouts.cs` | `Layout\WpfLayouts.cs` | `StackLayout`, `WrapLayout`, `DockPanelLayout`, `BorderLayout`, `ViewboxLayout` |
| `Data\MvvmBinding.cs` | `Data\MvvmBinding.cs` | `ObservableValue<T>`, `Observable*`, `ObservableList<T>`, `DataBinder` |
| `Data\GridModel.cs` | Split pure model out of `Data\DataBindingAndGrid.cs` | `BindingSource`, `IBindingList`, `DataColumn`, `GridModel` |
| `Animation\Animations.cs` | `Animation\Animations.cs` | `Easing`, `Interpolate`, `Float/Color/RectAnimation`, `Storyboard` |
| `Editing\TextDocument.cs` | `Editing\TextDocument.cs` | Line buffer, undo/redo, selections |
| `Editing\SyntaxHighlighting.cs` | `Editing\SyntaxHighlighting.cs` | Token styles and line cache |
| `Editing\LanguageLexers.cs` | `Editing\LanguageLexers.cs` | C#, Pascal, XML/Nuiform, JSON, Markdown lexers |
| `Editing\FoldingAndMarkers.cs` | `Editing\FoldingAndMarkers.cs` | Folding regions, bookmarks, diagnostics |
| `Design\NuiformMarkup.cs` | `Design\NuiformMarkup.cs` | `.nuiform` v2.1 XML parser + `Framework` root attribute |
| `Design\NuiformCodeGen.cs` | `Design\NuiformCodeGen.cs` | Parameterized by `NuiformTargetFramework` (`Windows` / `Multiplatform`) |
| `Design\CodeBehindSync.cs` | `Design\CodeBehindSync.cs` | Dual-file C# & Pascal event stub synchronizer |

# END-OF-TO-DO


