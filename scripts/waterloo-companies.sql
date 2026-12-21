INSERT INTO public."Company" (slug,name,website,"careersUrl",summary)
VALUES
 ('mecka-ai','Mecka AI','https://www.mecka.ai/','https://www.mecka.ai/careers','Mecka AI builds robotics hardware and data infrastructure for training physical AI systems.'),
 ('revyl','Revyl','https://revyl.com/','https://revyl.com/company/careers/','Revyl helps teams test mobile apps with AI agents and a cloud of real devices.'),
 ('skyflare','Skyflare','https://skyflare.tech/','https://skyflare.tech/careers/','Skyflare engineers work with organizations to bring AI into their day-to-day operations.'),
 ('physical-reality','Physical Reality','https://physicalreality.com/',NULL,'Physical Reality develops simulation and sensing tools for training and evaluating physical AI.'),
 ('gleam-labs','Gleam Labs','https://gleam.so/',NULL,'Gleam Labs builds personal coaching software in New York City, including tools for practicing communication skills.')
ON CONFLICT (slug) DO NOTHING
RETURNING name;
