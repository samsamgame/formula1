shader_type spatial;
render_mode blend_mix, depth_draw_opaque, cull_back, diffuse_burley, specular_schlick_ggx;

uniform sampler2D albedo_tex : source_color, filter_linear_mipmap_anisotropic;
uniform sampler2D normal_tex : hint_normal, filter_linear_mipmap_anisotropic;
uniform sampler2D roughness_tex : hint_roughness_g, filter_linear_mipmap_anisotropic;
uniform float uv_scale = 24.0;
uniform float rubber_grip_intensity : hint_range(0.0, 1.0) = 0.42;

void fragment() {
	vec2 uv = UV * uv_scale;
	vec3 base_albedo = texture(albedo_tex, uv).rgb;
	float racing_line_mask = exp(-pow((UV.x - 0.5) * 4.5, 2.0)) * rubber_grip_intensity;
	ALBEDO = mix(base_albedo, base_albedo * 0.62, racing_line_mask);
	NORMAL_MAP = texture(normal_tex, uv).rgb;
	NORMAL_MAP_DEPTH = 1.25;
	float raw_rough = texture(roughness_tex, uv).g;
	ROUGHNESS = clamp(raw_rough - racing_line_mask * 0.22, 0.28, 0.92);
	METALLIC = 0.04;
	SPECULAR = 0.55;
}
