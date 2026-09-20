{

  inputs = {
    miso.url = "github:dmjio/miso";
  };

  outputs = inputs:
    inputs.miso.inputs.flake-utils.lib.eachDefaultSystem (system:
      let
        pkgs = inputs.miso.inputs.nixpkgs.legacyPackages.${system};
        # Only the default shell runs the native social generator and the
        # Python-driven SEO spec; the browser and JS shells cross back into it
        # for those phases, so they stay unchanged.
        withNativeTools = shell: shell.overrideAttrs (old: {
          nativeBuildInputs = (old.nativeBuildInputs or []) ++ [ pkgs.imagemagick pkgs.file pkgs.python3 ];
          FONTCONFIG_FILE = pkgs.makeFontsConf {
            fontDirectories = [ pkgs.dejavu_fonts ./static/fonts ];
          };
        });
        shells = inputs.miso.outputs.devShells.${system};
      in {
        devShell = withNativeTools shells.default;
        devShells.hls = shells.hls;
        devShells.wasm = shells.wasm;
        devShells.ghcjs = shells.ghcjs;
      });

}
