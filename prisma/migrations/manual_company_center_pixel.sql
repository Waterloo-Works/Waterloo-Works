-- Adds Center Pixel to the companies directory. Safe to run again: a row with this slug or name is left as it is.
-- center.app redirects to centerpixel.com, so it is the same company and gets no row of its own.
INSERT INTO public."Company" (slug, name, website, "careersUrl", summary)
VALUES ('center-pixel', 'Center Pixel', 'https://centerpixel.com/', NULL,
  'Center Pixel builds software and command-line tools for engineers and agents.')
ON CONFLICT DO NOTHING
RETURNING slug, name, website, "careersUrl", summary;
