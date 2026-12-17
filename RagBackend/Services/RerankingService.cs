using System.Text;
using System.Text.Json;

public class RerankingService : IRerankingService
{
    private readonly HttpClient _httpClient;
    private readonly ILogger<RerankingService> _logger;
    private readonly string _rerankingUrl;

    public RerankingService(IConfiguration configuration, ILogger<RerankingService> logger)
    {
        _logger = logger;
        _rerankingUrl = configuration["LlamaCppRerankingServer:Url"] ?? "http://localhost:1338";
        _httpClient = new HttpClient
        {
            Timeout = TimeSpan.FromSeconds(30)
        };
    }

    public async Task<List<RerankedResult>> RerankAsync(string query, List<RerankedResult> candidates, int topN = 5)
    {
        if (candidates.Count == 0)
            return candidates;

        try
        {
            // Prepara i documenti per il reranking
            var documents = candidates.Select(c =>
                c.Metadata.GetValueOrDefault("content", "").ToString() ?? "").ToList();

            var rerankRequest = new
            {
                query = query,
                documents = documents,
                top_n = topN
            };

            var json = JsonSerializer.Serialize(rerankRequest);
            var content = new StringContent(json, Encoding.UTF8, "application/json");

            var response = await _httpClient.PostAsync($"{_rerankingUrl}/v1/rerank", content);

            if (!response.IsSuccessStatusCode)
            {
                _logger.LogWarning("Reranking failed with status {StatusCode}, falling back to original scores", response.StatusCode);
                return candidates.OrderByDescending(c => c.Score).Take(topN).ToList();
            }

            var responseJson = await response.Content.ReadAsStringAsync();
            var rerankResponse = JsonSerializer.Deserialize<RerankResponse>(responseJson, new JsonSerializerOptions
            {
                PropertyNameCaseInsensitive = true
            });

            if (rerankResponse?.Results == null)
            {
                _logger.LogWarning("Invalid reranking response, falling back to original scores");
                return candidates.OrderByDescending(c => c.Score).Take(topN).ToList();
            }

            // Combina i risultati originali con i punteggi di reranking
            // Il server restituisce solo i risultati migliori (top N), non tutti i candidati
            // Dobbiamo mappare correttamente usando l'indice del risultato
            var rerankedResults = candidates.Select((candidate, originalIndex) => new RerankedResult(
                candidate.Id,
                candidate.Score,
                candidate.Metadata,
                rerankResponse.Results.FirstOrDefault(r => r.Index == originalIndex)?.RelevanceScore ?? 0
            )).ToList();

            // Log per debug: mostra i punteggi di reranking
            _logger.LogInformation("Reranking results: {Results}",
                string.Join(", ", rerankedResults.Take(3).Select(r => $"{r.Id}: {r.RerankScore:F3}")));

            // Log per debug: mostra la risposta del server
            _logger.LogInformation("Server response: {Response}",
                string.Join(", ", rerankResponse.Results.Select(r => $"Index {r.Index}: {r.RelevanceScore:F3}")));

            // Log per debug: mostra gli indici originali
            _logger.LogInformation("Original indices: {Indices}",
                string.Join(", ", candidates.Select((c, i) => $"Index {i}: {c.Id}")));

            // Log per debug: mostra quanti risultati ha restituito il server
            _logger.LogInformation("Server returned {Count} results out of {Total} candidates",
                rerankResponse.Results.Count, candidates.Count);

            _logger.LogInformation("Reranking completed: {Count} results processed", rerankedResults.Count);

            // Ordina per punteggio di reranking e prendi i top N
            return rerankedResults
                .OrderByDescending(r => r.RerankScore)
                .Take(topN)
                .ToList();
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error during reranking, falling back to original scores");
            return candidates.OrderByDescending(c => c.Score).Take(topN).ToList();
        }
    }

    private class RerankResponse
    {
        public List<RerankResult> Results { get; set; } = new();
    }

    private class RerankResult
    {
        public int Index { get; set; }

        [System.Text.Json.Serialization.JsonPropertyName("relevance_score")]
        public double RelevanceScore { get; set; }
    }
}